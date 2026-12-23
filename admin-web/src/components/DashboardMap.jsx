import React, { useState, useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polygon, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { X, Maximize2 } from 'lucide-react';
import { AP_DISTRICTS, AP_STATE_CENTER } from '../data/apDistricts';
import DISTRICT_BOUNDARIES from '../data/ap_districts_boundaries.json';
import AP_STATE_BOUNDARY from '../data/ap_state_boundary.json';

// Fix for default marker icons in React Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png'
});

const resolveMediaUrl = (url, API_URL = '') => {
  if (!url) return null;
  return url.startsWith('http') ? url : `${API_URL}${url}`;
};

// Custom distinct markers for Submitted/Pending vs In Progress vs Completed/Solved
const getMarkerIcon = (status) => {
  const s = (status || '').toLowerCase();
  const isDone = s === 'solved' || s === 'completed';
  const isInProgress = s === 'in progress';

  const bgColor = isDone ? '#10b981' : isInProgress ? '#f59e0b' : '#ef4444';
  const iconSymbol = isDone ? '✓' : isInProgress ? '⚙' : '!';

  return L.divIcon({
    className: 'civic-map-marker',
    html: `
      <div style="
        background: ${bgColor};
        color: #ffffff;
        border: 2px solid #ffffff;
        border-radius: 50%;
        width: 30px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        font-size: 13px;
        box-shadow: 0 4px 10px rgba(0,0,0,0.38);
        cursor: pointer;
        transition: transform 0.15s ease;
      ">
        ${iconSymbol}
      </div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -15]
  });
};

// Outer world polygon ring for inverted mask (covers surrounding states & oceans)
const OUTER_WORLD_RING = [
  [38.0, 65.0],
  [38.0, 95.0],
  [6.0, 95.0],
  [6.0, 65.0],
  [38.0, 65.0]
];

function extractLatLngRings(geometry) {
  if (!geometry) return [];
  const rings = [];
  if (geometry.type === 'Polygon') {
    geometry.coordinates.forEach((ring) => {
      rings.push(ring.map((pt) => [pt[1], pt[0]]));
    });
  } else if (geometry.type === 'MultiPolygon') {
    geometry.coordinates.forEach((poly) => {
      poly.forEach((ring) => {
        rings.push(ring.map((pt) => [pt[1], pt[0]]));
      });
    });
  }
  return rings;
}

function findDistrictBoundary(selectedDistrict) {
  if (!selectedDistrict || selectedDistrict === 'All Districts') return null;
  const clean = selectedDistrict.trim().toLowerCase();

  for (const [name, data] of Object.entries(DISTRICT_BOUNDARIES)) {
    if (
      name.toLowerCase() === clean ||
      name.toLowerCase().includes(clean) ||
      clean.includes(name.toLowerCase())
    ) {
      return data;
    }
  }

  const meta = AP_DISTRICTS.find(
    (d) => d.name.toLowerCase() === clean || d.code.toLowerCase() === clean || d.hq.toLowerCase() === clean
  );
  if (meta && DISTRICT_BOUNDARIES[meta.name]) {
    return DISTRICT_BOUNDARIES[meta.name];
  }

  return null;
}

function districtMatchesReport(reportDistrict, targetDistrict) {
  const rDist = (reportDistrict || '').trim().toLowerCase();
  const tDist = (targetDistrict || '').trim().toLowerCase();
  if (!rDist || !tDist) return false;
  return rDist === tDist || rDist.includes(tDist) || tDist.includes(rDist);
}

// Smoothly fits the active boundary (single district OR entire AP state) and locks viewport bounds
function MapViewController({ activeBoundary, isStatewide }) {
  const map = useMap();

  useEffect(() => {
    if (!map || !map.getContainer()) return;

    const timer = setTimeout(() => {
      if (!map || !map._loaded || !map.getContainer()) return;
      try {
        map.invalidateSize();

        if (activeBoundary && activeBoundary.bbox) {
          const targetBounds = L.latLngBounds(activeBoundary.bbox);

          map.setMinZoom(4);
          map.setMaxZoom(18);
          map.setMaxBounds(null);

          map.fitBounds(targetBounds, {
            padding: isStatewide ? [14, 14] : [25, 25],
            maxZoom: isStatewide ? 9 : 13,
            animate: false
          });

          const fittedZoom = map.getZoom();
          map.setMinZoom(fittedZoom);
          map.setMaxBounds(targetBounds.pad(isStatewide ? 0.08 : 0.2));
        } else {
          map.setMinZoom(5);
          map.setMaxZoom(18);
          map.setMaxBounds(null);
        }
      } catch (err) {
        console.warn('Map bounds update skipped:', err?.message);
      }
    }, 60);

    return () => clearTimeout(timer);
  }, [map, activeBoundary, isStatewide]);

  return null;
}

const DashboardMap = ({
  reports = [],
  selectedDistrict = 'All Districts',
  onSelectDistrict = null,
  showResolved = true,
  API_URL = ''
}) => {
  const [modalImage, setModalImage] = useState(null);
  const [hoveredDistrict, setHoveredDistrict] = useState(null);
  const isStatewide = !selectedDistrict || selectedDistrict === 'All Districts';

  useEffect(() => {
    setHoveredDistrict(null);
  }, [selectedDistrict]);

  // Active cutout boundary: either selected district OR unioned 26-district Andhra Pradesh state
  const activeBoundary = useMemo(
    () => (isStatewide ? AP_STATE_BOUNDARY : findDistrictBoundary(selectedDistrict)),
    [isStatewide, selectedDistrict]
  );

  const activeRings = useMemo(
    () => (activeBoundary ? extractLatLngRings(activeBoundary.geometry) : []),
    [activeBoundary]
  );

  // Inverted mask: covers surrounding states & ocean, cutting out only AP state (or selected district)
  const invertedMaskPositions = useMemo(() => {
    if (!activeRings.length) return null;
    return [OUTER_WORLD_RING, ...activeRings];
  }, [activeRings]);

  // All 26 individual district overlays + per-district complaint metrics for All Districts mode
  const allDistrictLayers = useMemo(() => {
    return Object.entries(DISTRICT_BOUNDARIES).map(([name, data]) => {
      const rings = extractLatLngRings(data.geometry);
      const distReports = reports.filter((r) => districtMatchesReport(r.district, name));
      const activeCount = distReports.filter(
        (r) => r.status !== 'Solved' && r.status !== 'Completed'
      ).length;
      const solvedCount = distReports.length - activeCount;
      const meta = AP_DISTRICTS.find((d) => d.name.toLowerCase() === name.toLowerCase());
      return {
        name,
        hq: meta?.hq || '',
        rings,
        totalCount: distReports.length,
        activeCount,
        solvedCount
      };
    });
  }, [reports]);

  // Initial center and zoom calculation
  let initialCenter = [AP_STATE_CENTER.lat, AP_STATE_CENTER.lng];
  let initialZoom = AP_STATE_CENTER.zoom;

  if (activeBoundary && activeBoundary.bbox) {
    const rawBbox = activeBoundary.bbox;
    initialCenter = [
      (rawBbox[0][0] + rawBbox[1][0]) / 2,
      (rawBbox[0][1] + rawBbox[1][1]) / 2
    ];
    if (!isStatewide) {
      const maxSpan = Math.max(
        rawBbox[1][0] - rawBbox[0][0],
        rawBbox[1][1] - rawBbox[0][1]
      );
      initialZoom = maxSpan > 1.4 ? 8 : maxSpan > 0.8 ? 9 : 10;
    }
  }

  // Filter complaints inside active jurisdiction
  const mapReports = reports.filter((r) => {
    if (!showResolved && (r.status === 'Solved' || r.status === 'Completed')) {
      return false;
    }
    const lat = r.lat ?? r.latitude;
    const lng = r.lng ?? r.longitude;
    if (lat == null || lng == null || Number.isNaN(Number(lat)) || Number.isNaN(Number(lng))) {
      return false;
    }
    if (isStatewide) return true;
    return districtMatchesReport(r.district, selectedDistrict);
  });

  return (
    <div
      className="map-container"
      style={{ position: 'relative', width: '100%', height: '100%', minHeight: '360px', isolation: 'isolate', zIndex: 1 }}
    >
      <MapContainer
        center={initialCenter}
        zoom={initialZoom}
        minZoom={5}
        maxZoom={18}
        maxBoundsViscosity={1.0}
        style={{ height: '100%', width: '100%', borderRadius: '12px', background: '#f1f5f9' }}
      >
        <MapViewController activeBoundary={activeBoundary} isStatewide={isStatewide} />

        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          noWrap={true}
        />

        {/* 1. Inverted Mask: Masks everything outside AP state (in All Districts) or outside selected district */}
        {invertedMaskPositions && (
          <Polygon
            positions={invertedMaskPositions}
            interactive={false}
            pathOptions={{
              stroke: false,
              fillColor: '#f1f5f9',
              fillOpacity: 0.94
            }}
          />
        )}

        {/* 2A. All 26 Interactive District Boundaries in Statewide Mode */}
        {isStatewide &&
          allDistrictLayers.map((dist) => {
            const isHovered = hoveredDistrict === dist.name;
            const hasActive = dist.activeCount > 0;
            return (
              <Polygon
                key={dist.name}
                positions={dist.rings}
                pathOptions={{
                  color: isHovered ? '#047857' : '#059669',
                  weight: isHovered ? 2.6 : 1.25,
                  opacity: isHovered ? 1 : 0.78,
                  fillColor: hasActive ? '#f59e0b' : '#10b981',
                  fillOpacity: isHovered ? 0.24 : hasActive ? 0.14 : 0.05
                }}
                eventHandlers={{
                  mouseover: () => setHoveredDistrict(dist.name),
                  mouseout: () => setHoveredDistrict((prev) => (prev === dist.name ? null : prev)),
                  click: () => {
                    if (onSelectDistrict) {
                      onSelectDistrict(dist.name);
                    }
                  }
                }}
              >
                <Tooltip sticky direction="top" opacity={0.96}>
                  <div style={{ minWidth: '155px', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.84rem', color: '#0f172a' }}>
                      {dist.name}
                    </div>
                    {dist.hq && (
                      <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: '4px' }}>
                        HQ: {dist.hq}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: '8px', fontSize: '0.73rem', fontWeight: 700 }}>
                      <span style={{ color: '#0f172a' }}>{dist.totalCount} Total</span>
                      <span style={{ color: dist.activeCount > 0 ? '#dc2626' : '#059669' }}>
                        {dist.activeCount} Active
                      </span>
                      <span style={{ color: '#059669' }}>{dist.solvedCount} Solved</span>
                    </div>
                    {onSelectDistrict && (
                      <div style={{ fontSize: '0.68rem', color: '#059669', fontWeight: 700, marginTop: '4px' }}>
                        Click to view district &amp; complaints &rarr;
                      </div>
                    )}
                  </div>
                </Tooltip>
              </Polygon>
            );
          })}

        {/* 2B. Crisp Perimeter Outline (AP State perimeter or Selected District perimeter) */}
        {activeRings.length > 0 && (
          <Polygon
            positions={activeRings}
            interactive={false}
            pathOptions={{
              color: '#047857',
              weight: isStatewide ? 2.8 : 3.5,
              opacity: 1,
              fillColor: '#10b981',
              fillOpacity: isStatewide ? 0 : 0.05
            }}
          />
        )}

        {/* 3. Complaint Pin Markers */}
        {mapReports.map((report) => {
          const lat = Number(report.lat ?? report.latitude);
          const lng = Number(report.lng ?? report.longitude);
          const beforeImg = resolveMediaUrl(report.image_url, API_URL);
          const s = (report.status || '').toLowerCase();
          const badgeBg = s === 'completed' || s === 'solved' ? '#dcfce7' : s === 'in progress' ? '#fef3c7' : '#fee2e2';
          const badgeColor = s === 'completed' || s === 'solved' ? '#15803d' : s === 'in progress' ? '#b45309' : '#dc2626';

          return (
            <Marker key={report.id} position={[lat, lng]} icon={getMarkerIcon(report.status)}>
              <Popup>
                <div style={{ padding: '0.3rem', minWidth: '220px', maxWidth: '280px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>
                      #{report.id} {report.category}
                    </span>
                  </div>
                  <div style={{ marginBottom: '0.4rem', display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '0.15rem 0.45rem',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        backgroundColor: badgeBg,
                        color: badgeColor
                      }}
                    >
                      ● {report.status}
                    </span>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '0.15rem 0.45rem',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        backgroundColor: '#f1f5f9',
                        color: '#475569'
                      }}
                    >
                      {report.district || 'District'}
                    </span>
                  </div>

                  <div style={{ fontSize: '0.78rem', color: '#334155', lineHeight: 1.45 }}>
                    <div>
                      <strong>Exact Location:</strong> {report.address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px' }}>
                      📍 GPS: {lat.toFixed(5)}, {lng.toFixed(5)}
                    </div>
                    {report.department && (
                      <div style={{ marginTop: '2px' }}>
                        <strong>Department:</strong> {report.department}
                      </div>
                    )}
                    {report.staff_name && (
                      <div style={{ color: '#0284c7', fontWeight: 600, marginTop: '2px' }}>
                        <strong>Assigned Agent:</strong> {report.staff_name}
                      </div>
                    )}
                  </div>

                  {beforeImg && (
                    <div style={{ marginTop: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#475569' }}>
                          📷 Original Uploaded Photo
                        </span>
                        <span style={{ fontSize: '0.68rem', color: '#15803d', fontWeight: 600 }}>
                          (Click to expand)
                        </span>
                      </div>
                      <div
                        onClick={() => setModalImage(report)}
                        style={{
                          cursor: 'pointer',
                          position: 'relative',
                          borderRadius: '6px',
                          overflow: 'hidden',
                          border: '2px solid #cbd5e1',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.08)'
                        }}
                        title="Click to view original full size"
                      >
                        <img
                          src={beforeImg}
                          alt="Citizen Uploaded Photo"
                          style={{
                            width: '100%',
                            maxHeight: '135px',
                            objectFit: 'cover',
                            display: 'block'
                          }}
                        />
                        <div
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            backgroundColor: 'rgba(15, 23, 42, 0.75)',
                            color: '#ffffff',
                            padding: '0.25rem 0.5rem',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.3rem'
                          }}
                        >
                          <Maximize2 size={12} /> View original full size
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {/* Full-Screen Original Image Modal */}
      {modalImage && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            padding: '1.5rem',
            backdropFilter: 'blur(5px)'
          }}
          onClick={() => setModalImage(null)}
        >
          <div
            style={{
              position: 'relative',
              maxWidth: '92vw',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                color: '#ffffff',
                marginBottom: '0.75rem',
                padding: '0 0.5rem'
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                  #{modalImage.id} {modalImage.category} - Original Citizen Upload
                </h3>
                <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
                  📍 Exact Location: {modalImage.address || `${Number(modalImage.lat ?? modalImage.latitude).toFixed(5)}, ${Number(modalImage.lng ?? modalImage.longitude).toFixed(5)}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalImage(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.2)',
                  border: 'none',
                  color: '#ffffff',
                  borderRadius: '50%',
                  width: '38px',
                  height: '38px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div
              style={{
                display: 'flex',
                gap: '1.5rem',
                justifyContent: 'center',
                alignItems: 'center',
                maxHeight: '78vh',
                flexWrap: 'wrap'
              }}
            >
              {resolveMediaUrl(modalImage.image_url, API_URL) && (
                <div style={{ textAlign: 'center', maxHeight: '78vh' }}>
                  <div style={{ color: '#f87171', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    ● Reported Problem (Citizen Camera Upload)
                  </div>
                  <img
                    src={resolveMediaUrl(modalImage.image_url, API_URL)}
                    alt="Citizen Original Photo"
                    style={{
                      maxWidth: modalImage.resolution_image_url ? '45vw' : '88vw',
                      maxHeight: '72vh',
                      objectFit: 'contain',
                      borderRadius: '8px',
                      border: '2px solid #ef4444',
                      boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.6)'
                    }}
                  />
                </div>
              )}

              {resolveMediaUrl(modalImage.resolution_image_url, API_URL) && (
                <div style={{ textAlign: 'center', maxHeight: '78vh' }}>
                  <div style={{ color: '#4ade80', fontSize: '0.82rem', fontWeight: 700, marginBottom: '6px' }}>
                    ● Resolution Proof (Agent Fixed)
                  </div>
                  <img
                    src={resolveMediaUrl(modalImage.resolution_image_url, API_URL)}
                    alt="Agent Resolution Photo"
                    style={{
                      maxWidth: '45vw',
                      maxHeight: '72vh',
                      objectFit: 'contain',
                      borderRadius: '8px',
                      border: '2px solid #10b981',
                      boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.6)'
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardMap;
