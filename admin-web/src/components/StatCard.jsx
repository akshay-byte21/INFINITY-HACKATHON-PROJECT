import React from 'react';

const StatCard = ({
  title,
  value,
  icon,
  iconBg,
  trend,
  trendDanger = false,
  subtitle = 'vs previous month',
  onClick
}) => {
  return (
    <div
      className={`stat-card ${onClick ? 'interactive' : ''}`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') onClick(); } : undefined}
    >
      <div className="stat-info">
        <h3>{title}</h3>
        <div className="stat-value">{value}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.6rem', flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              padding: '0.14rem 0.5rem',
              borderRadius: '999px',
              fontSize: '0.73rem',
              fontWeight: 700,
              backgroundColor: trendDanger ? '#fef2f2' : '#ecfdf5',
              color: trendDanger ? '#dc2626' : '#059669'
            }}
          >
            {trend}
          </span>
          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>
            {subtitle}
          </span>
        </div>
      </div>

      <div className="stat-icon" style={{ backgroundColor: iconBg }}>
        {icon}
      </div>
    </div>
  );
};

export default StatCard;
