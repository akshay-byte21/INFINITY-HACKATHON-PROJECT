import React from 'react';
import { Bell, Clock, Trash2, MapPin } from 'lucide-react';

const NotificationsModule = ({ notifications = [], onClear, lastSyncedAt = null }) => {
  return (
    <div className="card">
      <div className="card-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <h2 className="card-title">Live Event Feed</h2>
            <span className="live-pill">
              <span className="live-dot" /> Listening (5s sync)
            </span>
          </div>
          <div className="card-subtitle">
            Real-time log of new citizen grievances entering the active district scope
            {lastSyncedAt ? ` · Last synced ${lastSyncedAt.toLocaleTimeString()}` : ''}
          </div>
        </div>

        {notifications.length > 0 && (
          <button type="button" onClick={onClear} className="btn btn-secondary">
            <Trash2 size={14} />
            <span>Clear Feed</span>
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem 1.5rem', color: 'var(--text-secondary)' }}>
          <div
            style={{
              width: '58px',
              height: '58px',
              borderRadius: '16px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1rem'
            }}
          >
            <Bell size={26} color="#94a3b8" />
          </div>
          <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
            All Caught Up
          </div>
          <p style={{ fontSize: '0.86rem', marginTop: '0.35rem', maxWidth: '380px', marginInline: 'auto' }}>
            New citizen complaint submissions detected while your dashboard session is open will stream here automatically.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          {notifications.map((n) => (
            <div
              key={n.id}
              style={{
                padding: '1rem 1.15rem',
                borderLeft: '4px solid var(--primary-color)',
                backgroundColor: '#f8fafc',
                border: '1px solid var(--border-color)',
                borderLeftWidth: '4px',
                borderLeftColor: 'var(--primary-color)',
                borderRadius: '0 12px 12px 0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '1rem',
                flexWrap: 'wrap'
              }}
            >
              <div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '0.25rem' }}>{n.title}</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: '0.45rem' }}>
                  {n.message}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', fontSize: '0.75rem', color: '#64748b' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Clock size={12} /> {n.time}
                  </span>
                  {n.district && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#047857', fontWeight: 600 }}>
                      <MapPin size={12} /> {n.district}
                    </span>
                  )}
                </div>
              </div>
              {n.category && <span className="badge badge-others">{n.category}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NotificationsModule;
