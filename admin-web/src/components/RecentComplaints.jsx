import React, { useState } from 'react';
import { Eye, X, UserPlus, MapPin, ExternalLink, Calendar, UserCheck, Inbox, ArrowRight } from 'lucide-react';
import axios from 'axios';

const resolveMediaUrl = (url, API_URL) => {
  if (!url) return null;
  return url.startsWith('http') ? url : `${API_URL}${url}`;
};

const RecentComplaints = ({
  reports = [],
  API_URL,
  limit = null,
  title = 'Recent Complaints',
  hideHeader = false,
  onViewAll = null,
  onRefresh = null,
  onToast = null
}) => {
  const [selectedReport, setSelectedReport] = useState(null);
  const [assignModal, setAssignModal] = useState({ isOpen: false, report: null });
  const [staffList, setStaffList] = useState([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState('');
  const [assigning, setAssigning] = useState(false);

  const getBadgeClass = (category) => {
    const cls = (category || 'others').toLowerCase().replace(/[^a-z0-9]/g, '');
    return `badge badge-${cls}`;
  };

  const getStatusClass = (status) => {
    const cls = (status || 'submitted').toLowerCase().replace(/\s+/g, '');
    return `status-badge status-${cls}`;
  };

  const getPriority = (category) => {
    if (category === 'Road Damage' || category === 'Water Supply') return 'High';
    if (category === 'Street Light') return 'Medium';
    return 'Low';
  };

  const getPriorityClass = (priority) => `priority-badge priority-${priority.toLowerCase()}`;

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const d = new Date(dateString);
    return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}\n${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
  };

  const handleAssignClick = async (report) => {
    setSelectedStaff(report.assigned_staff_id ? String(report.assigned_staff_id) : '');
    setAssignModal({ isOpen: true, report });
    setLoadingStaff(true);
    try {
      const distQuery = report.district ? `?district=${encodeURIComponent(report.district)}` : '';
      const response = await axios.get(`${API_URL}/admin/staff${distQuery}`);
      const allStaff = response.data.staff || [];

      const normalize = (str) => (str || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');
      const reportDept = normalize(report.department);

      let filtered = allStaff.filter((s) => normalize(s.department) === reportDept);
      if (filtered.length === 0) {
        filtered = allStaff.filter((s) => {
          const sDept = normalize(s.department);
          return sDept.includes(reportDept) || reportDept.includes(sDept);
        });
      }
      if (filtered.length === 0) {
        filtered = allStaff;
      }

      setStaffList(filtered);
    } catch (err) {
      console.error(err);
      if (onToast) onToast('Could not load department staff list.', 'error', 'Fetch Error');
    } finally {
      setLoadingStaff(false);
    }
  };

  const submitAssignment = async () => {
    if (!selectedStaff || !assignModal.report) return;
    setAssigning(true);
    try {
      await axios.put(`${API_URL}/admin/reports/${assignModal.report.id}/assign`, {
        staff_id: selectedStaff
      });
      const assignedObj = staffList.find((s) => String(s.id) === String(selectedStaff));
      if (onToast) {
        onToast(
          `Complaint #${assignModal.report.id} assigned to ${assignedObj?.name || 'field agent'}.`,
          'success',
          'Agent Dispatched'
        );
      }
      setAssignModal({ isOpen: false, report: null });
      if (selectedReport && selectedReport.id === assignModal.report.id) {
        setSelectedReport(null);
      }
      if (onRefresh) {
        await onRefresh();
      } else {
        window.location.reload();
      }
    } catch (err) {
      console.error('Error assigning staff:', err);
      if (onToast) {
        onToast(err.response?.data?.error || 'Failed to assign staff.', 'error', 'Assignment Failed');
      } else {
        alert('Failed to assign staff.');
      }
    } finally {
      setAssigning(false);
    }
  };

  const visibleReports = limit ? reports.slice(0, limit) : reports;

  return (
    <div className={hideHeader ? '' : 'card'}>
      {!hideHeader && (
        <div className="card-header">
          <div>
            <h2 className="card-title">{title}</h2>
            <div className="card-subtitle">
              Showing {visibleReports.length} of {reports.length} registered records
            </div>
          </div>
          {onViewAll && reports.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={onViewAll}>
              <span>View All ({reports.length})</span>
              <ArrowRight size={15} />
            </button>
          )}
        </div>
      )}

      {visibleReports.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3.25rem 1.5rem', color: 'var(--text-secondary)' }}>
          <Inbox size={42} style={{ margin: '0 auto 0.75rem', opacity: 0.35 }} />
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
            No Matching Complaints Found
          </div>
          <div style={{ fontSize: '0.85rem' }}>
            Adjust your district or status filters to inspect other records.
          </div>
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Issue & Evidence</th>
                <th>Category</th>
                <th>Location</th>
                <th>Priority</th>
                <th>Status & Agent</th>
                <th>Citizen</th>
                <th>Reported</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleReports.map((report) => {
                const priority = getPriority(report.category);
                const beforeSrc = resolveMediaUrl(report.image_url, API_URL);
                const afterSrc = resolveMediaUrl(report.resolution_image_url, API_URL);

                return (
                  <tr key={report.id}>
                    <td className="mono" style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                      #{report.id}
                    </td>
                    <td>
                      <div className="complaint-cell">
                        {beforeSrc ? (
                          <img
                            src={beforeSrc}
                            alt="Reported issue"
                            className="complaint-img"
                            onClick={() => setSelectedReport(report)}
                            style={{ cursor: 'pointer', border: '2px solid #fca5a5' }}
                            title="Inspect citizen photo"
                          />
                        ) : (
                          <div
                            className="complaint-img"
                            style={{ backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.68rem', fontWeight: 700 }}
                          >
                            N/A
                          </div>
                        )}
                        {afterSrc && (
                          <img
                            src={afterSrc}
                            alt="Resolved proof"
                            className="complaint-img"
                            onClick={() => setSelectedReport(report)}
                            style={{ cursor: 'pointer', border: '2px solid #6ee7b7' }}
                            title="Inspect resolution photo"
                          />
                        )}
                        <div style={{ minWidth: 0, maxWidth: '210px' }}>
                          <div
                            onClick={() => setSelectedReport(report)}
                            style={{
                              fontWeight: 600,
                              color: '#0f172a',
                              cursor: 'pointer',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                            title={report.description}
                          >
                            {report.description || 'No description'}
                          </div>
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                            {report.department || 'Unrouted Dept'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className={getBadgeClass(report.category)}>{report.category}</span>
                    </td>
                    <td>
                      <div style={{ fontWeight: 700, color: '#047857', fontSize: '0.78rem' }}>
                        {report.district || 'Andhra Pradesh'}
                      </div>
                      <div
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--text-secondary)',
                          maxWidth: '160px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                        title={report.address || 'Unknown'}
                      >
                        {report.address || 'GPS location pinned'}
                      </div>
                    </td>
                    <td>
                      <span className={getPriorityClass(priority)}>{priority}</span>
                    </td>
                    <td>
                      <span className={getStatusClass(report.status)}>{report.status}</span>
                      <div style={{ fontSize: '0.73rem', marginTop: '0.28rem', fontWeight: 600, color: report.staff_name ? '#047857' : '#dc2626' }}>
                        {report.staff_name ? `Agent: ${report.staff_name}` : 'Unassigned'}
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                      {report.user_name || report.user_identifier || 'Citizen'}
                    </td>
                    <td style={{ color: 'var(--text-secondary)', whiteSpace: 'pre-line', fontSize: '0.78rem' }}>
                      {formatDate(report.created_at)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.45rem', alignItems: 'center' }}>
                        <button
                          type="button"
                          onClick={() => setSelectedReport(report)}
                          className="btn btn-secondary"
                          style={{ padding: '0.38rem 0.62rem', fontSize: '0.78rem' }}
                          title="Inspect complaint details and photos"
                        >
                          <Eye size={14} />
                          <span>Inspect</span>
                        </button>
                        {!report.staff_name && report.status !== 'Completed' && report.status !== 'Solved' && (
                          <button
                            type="button"
                            onClick={() => handleAssignClick(report)}
                            className="btn btn-primary"
                            style={{ padding: '0.38rem 0.68rem', fontSize: '0.78rem' }}
                            title="Assign Field Agent"
                          >
                            <UserPlus size={14} />
                            <span>Assign</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Rich Inspection Lightbox & Details Modal */}
      {selectedReport && (
        <div className="modal-overlay" onClick={() => setSelectedReport(null)}>
          <div
            className="modal-panel"
            style={{ maxWidth: '860px', padding: '1.5rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                  <span className="mono" style={{ fontWeight: 700, fontSize: '0.9rem', color: '#059669' }}>
                    REPORT #{selectedReport.id}
                  </span>
                  <span className={getBadgeClass(selectedReport.category)}>{selectedReport.category}</span>
                  <span className={getStatusClass(selectedReport.status)}>{selectedReport.status}</span>
                </div>
                <h3 style={{ margin: '0.45rem 0 0', fontSize: '1.12rem', fontWeight: 800, color: '#0f172a' }}>
                  {selectedReport.description || 'Citizen Grievance Report'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="btn btn-ghost"
                style={{ padding: '0.4rem' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Metadata strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
              <div style={{ padding: '0.75rem 0.9rem', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Jurisdiction</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <MapPin size={14} color="#059669" /> {selectedReport.district || 'Andhra Pradesh'}
                </div>
                <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '0.2rem' }}>{selectedReport.address || 'Coordinates pinned'}</div>
              </div>

              <div style={{ padding: '0.75rem 0.9rem', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Department & Agent</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.2rem' }}>{selectedReport.department || 'Unassigned Dept'}</div>
                <div style={{ fontSize: '0.78rem', color: selectedReport.staff_name ? '#059669' : '#dc2626', fontWeight: 600, marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <UserCheck size={13} /> {selectedReport.staff_name || 'Not assigned yet'}
                </div>
              </div>

              <div style={{ padding: '0.75rem 0.9rem', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Citizen & Timestamp</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.2rem' }}>
                  {selectedReport.user_name || selectedReport.user_identifier || 'Anonymous'}
                </div>
                <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '0.2rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Calendar size={12} /> {new Date(selectedReport.created_at).toLocaleString()}
                </div>
              </div>
            </div>

            {/* Photos Comparison */}
            <div style={{ display: 'grid', gridTemplateColumns: selectedReport.resolution_image_url ? '1fr 1fr' : '1fr', gap: '1rem', marginBottom: '1.25rem' }}>
              <div style={{ background: '#0f172a', borderRadius: '14px', padding: '0.85rem', textAlign: 'center' }}>
                <div style={{ color: '#fca5a5', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.6rem' }}>
                  Citizen Reported Evidence
                </div>
                {resolveMediaUrl(selectedReport.image_url, API_URL) ? (
                  <img
                    src={resolveMediaUrl(selectedReport.image_url, API_URL)}
                    alt="Reported Issue"
                    style={{ maxWidth: '100%', maxHeight: '340px', objectFit: 'contain', borderRadius: '8px' }}
                  />
                ) : (
                  <div style={{ padding: '3rem 1rem', color: '#94a3b8', fontSize: '0.85rem' }}>No image uploaded</div>
                )}
              </div>

              {selectedReport.resolution_image_url && (
                <div style={{ background: '#0f172a', borderRadius: '14px', padding: '0.85rem', textAlign: 'center' }}>
                  <div style={{ color: '#6ee7b7', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.6rem' }}>
                    Field Agent Resolution Proof
                  </div>
                  <img
                    src={resolveMediaUrl(selectedReport.resolution_image_url, API_URL)}
                    alt="Resolution Verification"
                    style={{ maxWidth: '100%', maxHeight: '340px', objectFit: 'contain', borderRadius: '8px' }}
                  />
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                {(selectedReport.lat ?? selectedReport.latitude) != null && (selectedReport.lng ?? selectedReport.longitude) != null && (
                  <a
                    href={`https://www.google.com/maps?q=${selectedReport.lat ?? selectedReport.latitude},${selectedReport.lng ?? selectedReport.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary"
                    style={{ textDecoration: 'none' }}
                  >
                    <ExternalLink size={14} />
                    <span>
                      Open Exact GPS ({Number(selectedReport.lat ?? selectedReport.latitude).toFixed(4)}, {Number(selectedReport.lng ?? selectedReport.longitude).toFixed(4)})
                    </span>
                  </a>
                )}
              </div>

              <div style={{ display: 'flex', gap: '0.6rem' }}>
                {selectedReport.status !== 'Completed' && selectedReport.status !== 'Solved' && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleAssignClick(selectedReport)}
                  >
                    <UserPlus size={15} />
                    <span>{selectedReport.staff_name ? 'Reassign Agent' : 'Assign Field Agent'}</span>
                  </button>
                )}
                <button type="button" className="btn btn-secondary" onClick={() => setSelectedReport(null)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Assign Agent Modal */}
      {assignModal.isOpen && assignModal.report && (
        <div className="modal-overlay" onClick={() => setAssignModal({ isOpen: false, report: null })}>
          <div
            className="modal-panel"
            style={{ maxWidth: '440px', padding: '1.65rem' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 800 }}>Dispatch Field Agent</h3>
              <button
                type="button"
                onClick={() => setAssignModal({ isOpen: false, report: null })}
                className="btn btn-ghost"
                style={{ padding: '0.35rem' }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ marginBottom: '1.15rem', color: 'var(--text-secondary)', fontSize: '0.86rem', lineHeight: 1.5 }}>
              Select an officer from <strong>{assignModal.report.department || 'Municipal Dept'}</strong> ({assignModal.report.district || 'Andhra Pradesh'}) for Report <strong>#{assignModal.report.id}</strong>.
            </p>

            <select
              className="select-modern"
              value={selectedStaff}
              onChange={(e) => setSelectedStaff(e.target.value)}
              disabled={loadingStaff}
              style={{ width: '100%', padding: '0.72rem 0.85rem', marginBottom: '1.4rem' }}
            >
              <option value="">
                {loadingStaff ? 'Loading department agents...' : '-- Select Field Agent --'}
              </option>
              {staffList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.phone}) {s.district ? `· ${s.district}` : ''}
                </option>
              ))}
            </select>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setAssignModal({ isOpen: false, report: null })}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={submitAssignment}
                disabled={!selectedStaff || assigning}
              >
                <UserPlus size={15} />
                <span>{assigning ? 'Dispatching...' : 'Confirm Assignment'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default RecentComplaints;
