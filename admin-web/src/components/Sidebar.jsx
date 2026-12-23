import React from 'react';
import {
  LayoutDashboard,
  FileText,
  ListTree,
  Building2,
  Users,
  FileBarChart,
  PieChart,
  Bell,
  MapPin,
  X,
  ShieldCheck
} from 'lucide-react';

const Sidebar = ({
  activeTab,
  setActiveTab,
  unreadCount = 0,
  pendingCount = 0,
  adminUser = null,
  isOpen = false,
  onClose = () => {}
}) => {
  const handleSelect = (tab) => {
    setActiveTab(tab);
    onClose();
  };

  const navSections = [
    {
      label: 'Command',
      items: [
        { id: 'Dashboard', label: 'Overview', icon: LayoutDashboard },
        { id: 'Complaints', label: 'Complaints', icon: FileText, badge: pendingCount > 0 ? pendingCount : null, badgeColor: '#f59e0b' }
      ]
    },
    {
      label: 'Operations',
      items: [
        { id: 'Departments', label: 'Departments & Agents', icon: Building2 },
        { id: 'Categories', label: 'Categories', icon: ListTree },
        { id: 'Users', label: 'Citizens Directory', icon: Users }
      ]
    },
    {
      label: 'Intelligence',
      items: [
        { id: 'Analytics', label: 'AI Analytics', icon: PieChart },
        { id: 'Reports', label: 'Reports & Export', icon: FileBarChart }
      ]
    }
  ];

  const displayName = adminUser?.name || adminUser?.username || 'Municipal Admin';
  const roleLabel = adminUser?.role === 'super_admin'
    ? 'State Super Admin'
    : `${adminUser?.district || 'District'} Officer`;
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'AP';

  return (
    <>
      <div className={`sidebar-backdrop ${isOpen ? 'open' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${isOpen ? 'open' : ''}`}>
        <div className="sidebar-logo">
          <div className="sidebar-logo-mark">
            <MapPin size={20} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#ffffff', lineHeight: 1.2 }}>
              AP Civic Command
            </div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '0.12rem' }}>
              Problem Reporter
            </div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onClose}
            aria-label="Close navigation menu"
            style={{ background: 'rgba(255,255,255,0.08)', border: 'none', color: '#cbd5e1', width: '32px', height: '32px' }}
          >
            <X size={16} />
          </button>
        </div>

        <nav className="nav-links" style={{ flex: 1 }}>
          {navSections.map((section) => (
            <div key={section.label} style={{ marginBottom: '0.45rem' }}>
              <div className="sidebar-section-label">{section.label}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`nav-link ${isActive ? 'active' : ''}`}
                      onClick={() => handleSelect(item.id)}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                      {item.badge !== null && item.badge !== undefined && (
                        <span
                          className="nav-badge"
                          style={{
                            backgroundColor: isActive ? 'rgba(16, 185, 129, 0.25)' : 'rgba(245, 158, 11, 0.2)',
                            color: isActive ? '#34d399' : '#fbbf24'
                          }}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div style={{ marginTop: 'auto', paddingTop: '1rem', borderTop: '1px solid var(--sidebar-border)' }}>
          <button
            type="button"
            className={`nav-link ${activeTab === 'Notifications' ? 'active' : ''}`}
            onClick={() => handleSelect('Notifications')}
          >
            <Bell size={18} />
            <span>Notifications</span>
            {unreadCount > 0 && (
              <span className="nav-badge" style={{ backgroundColor: '#ef4444', color: '#ffffff' }}>
                {unreadCount}
              </span>
            )}
          </button>

          <div
            style={{
              marginTop: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              padding: '0.7rem 0.75rem',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid var(--sidebar-border)'
            }}
          >
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #10b981 0%, #047857 100%)',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              {initials}
            </div>
            <div style={{ minWidth: 0, textAlign: 'left' }}>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  color: '#f8fafc',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {displayName}
              </div>
              <div
                style={{
                  fontSize: '0.73rem',
                  color: '#94a3b8',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  marginTop: '0.1rem'
                }}
              >
                <ShieldCheck size={11} color="#34d399" />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {roleLabel}
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
