import React, { useState, useEffect } from 'react';
import { MapPin, LogOut, ShieldCheck, Menu, RefreshCw, Clock } from 'lucide-react';
import { AP_DISTRICTS } from '../data/apDistricts';

const TAB_TITLES = {
  Dashboard: 'Command Overview',
  Complaints: 'Complaints Registry',
  Categories: 'Issue Categories',
  Departments: 'Departments & Field Force',
  Users: 'Registered Citizens',
  Reports: 'Reports & Data Export',
  Analytics: 'AI Operational Analytics',
  Notifications: 'Live Event Stream'
};

const Header = ({
  adminUser,
  selectedDistrict,
  setSelectedDistrict,
  onLogout,
  onToggleMobileMenu,
  onRefresh,
  isRefreshing = false,
  activeTab = 'Dashboard'
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentDate(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const dateStr = currentDate.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  const timeStr = currentDate.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

  const isSuperAdmin = adminUser?.role === 'super_admin';
  const scopeLabel = isSuperAdmin
    ? selectedDistrict === 'All Districts'
      ? 'Statewide · All 26 Districts'
      : `${selectedDistrict} District`
    : `${adminUser?.district || 'District'} Jurisdiction`;

  return (
    <header className="header">
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}>
        {onToggleMobileMenu && (
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onToggleMobileMenu}
            aria-label="Open navigation menu"
          >
            <Menu size={19} />
          </button>
        )}

        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
              {TAB_TITLES[activeTab] || activeTab}
            </h1>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '0.2rem 0.6rem',
                borderRadius: '999px',
                backgroundColor: isSuperAdmin ? '#eff6ff' : '#ecfdf5',
                color: isSuperAdmin ? '#1d4ed8' : '#047857',
                border: `1px solid ${isSuperAdmin ? '#bfdbfe' : '#a7f3d0'}`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem'
              }}
            >
              <ShieldCheck size={12} />
              {isSuperAdmin ? 'Super Admin' : 'District Admin'}
            </span>
          </div>
          <p style={{ margin: '0.15rem 0 0', color: 'var(--text-secondary)', fontSize: '0.8rem', fontWeight: 500 }}>
            {scopeLabel} · Andhra Pradesh Municipal Portal
          </p>
        </div>
      </div>

      <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
        <div className="live-pill" title="Auto-syncing live complaints every 5 seconds">
          <span className="live-dot" />
          <span>Live Sync</span>
        </div>

        {/* District Switcher (Super-Admin) or Locked Jurisdiction Pill */}
        {isSuperAdmin ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '0.38rem 0.7rem'
            }}
          >
            <MapPin size={15} color="#059669" />
            <select
              aria-label="Filter by District"
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                fontSize: '0.82rem',
                fontWeight: 600,
                color: '#0f172a',
                cursor: 'pointer',
                outline: 'none'
              }}
            >
              <option value="All Districts">All 26 Districts (State)</option>
              {AP_DISTRICTS.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name} ({d.hq})
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '10px',
              padding: '0.42rem 0.8rem'
            }}
          >
            <MapPin size={15} color="#059669" />
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#065f46' }}>
              {adminUser?.district} District
            </span>
          </div>
        )}

        {/* Clock */}
        <div
          className="mono"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            padding: '0.42rem 0.75rem',
            border: '1px solid var(--border-color)',
            borderRadius: '10px',
            backgroundColor: '#ffffff',
            fontSize: '0.76rem',
            fontWeight: 600,
            color: '#475569'
          }}
        >
          <Clock size={13} color="#64748b" />
          <span>{dateStr} · {timeStr}</span>
        </div>

        {/* Manual Refresh */}
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="btn btn-secondary"
            title="Refresh data now"
            style={{ padding: '0.45rem 0.72rem' }}
          >
            <RefreshCw size={15} className={isRefreshing ? 'spin' : ''} />
          </button>
        )}

        {/* Logout */}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            title="Sign out of Admin Portal"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.45rem 0.82rem',
              borderRadius: '10px',
              border: '1px solid #fecaca',
              backgroundColor: '#fef2f2',
              color: '#dc2626',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer'
            }}
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </header>
  );
};

export default Header;
