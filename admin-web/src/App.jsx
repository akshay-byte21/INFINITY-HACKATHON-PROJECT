import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import {
  FileText,
  Clock,
  CheckCircle2,
  Activity,
  X,
  CheckCircle,
  AlertCircle,
  Bell,
  ArrowUpRight
} from 'lucide-react';
import './App.css';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import StatCard from './components/StatCard';
import DashboardMap from './components/DashboardMap';
import DepartmentChart from './components/DepartmentChart';
import RecentComplaints from './components/RecentComplaints';
import ComplaintsView from './components/ComplaintsView';
import CategoriesView from './components/CategoriesView';
import DepartmentsView from './components/DepartmentsView';
import UsersView from './components/UsersView';
import ReportsModule from './components/ReportsModule';
import AnalyticsModule from './components/AnalyticsModule';
import NotificationsModule from './components/NotificationsModule';
import AdminLogin from './components/AdminLogin';
import { subscribeCivicRealtime } from './utils/realtimeClient';

const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
const API_URL = isLocalhost ? 'http://localhost:5001' : window.location.origin;

function App() {
  const [adminToken, setAdminToken] = useState(() => localStorage.getItem('admin_token') || null);
  const [adminUser, setAdminUser] = useState(() => {
    try {
      const saved = localStorage.getItem('admin_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [selectedDistrict, setSelectedDistrict] = useState(() => {
    try {
      const saved = localStorage.getItem('admin_user');
      const parsed = saved ? JSON.parse(saved) : null;
      return parsed && parsed.role === 'district_admin' ? parsed.district : 'All Districts';
    } catch {
      return 'All Districts';
    }
  });

  const [activeTab, setActiveTab] = useState('Dashboard');
  const [complaintStatusPreset, setComplaintStatusPreset] = useState('All');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showResolvedOnMap, setShowResolvedOnMap] = useState(true);

  const [reports, setReports] = useState([]);
  const [usersCount, setUsersCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const knownReportIds = useRef(new Set());
  const isFirstFetch = useRef(true);

  const addToast = useCallback((message, type = 'info', title = null) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [{ id, message, type, title }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const handleLogin = (token, admin) => {
    localStorage.setItem('admin_token', token);
    localStorage.setItem('admin_user', JSON.stringify(admin));
    setAdminToken(token);
    setAdminUser(admin);
    if (admin.role === 'district_admin') {
      setSelectedDistrict(admin.district);
    } else {
      setSelectedDistrict('All Districts');
    }
    knownReportIds.current = new Set();
    isFirstFetch.current = true;
    addToast(`Signed in as ${admin.role === 'super_admin' ? 'State Super Admin' : `${admin.district} Officer`}`, 'success', 'Session Active');
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
    setAdminToken(null);
    setAdminUser(null);
    setReports([]);
    knownReportIds.current = new Set();
    isFirstFetch.current = true;
  };

  const fetchData = useCallback(async (manual = false) => {
    if (!adminToken) return;
    if (manual) setIsRefreshing(true);

    try {
      const distParam =
        selectedDistrict && selectedDistrict !== 'All Districts'
          ? `?district=${encodeURIComponent(selectedDistrict)}`
          : '';

      const [reportsRes, usersRes] = await Promise.all([
        axios.get(`${API_URL}/admin/reports${distParam}`),
        axios.get(`${API_URL}/admin/users`)
      ]);

      const fetchedReports = reportsRes.data.reports || [];
      setReports(fetchedReports);
      setUsersCount((usersRes.data.users || []).length);
      setLastSyncedAt(new Date());

      if (isFirstFetch.current) {
        fetchedReports.forEach((r) => knownReportIds.current.add(r.id));
        isFirstFetch.current = false;
      } else {
        const newNotifications = [];
        fetchedReports.forEach((r) => {
          if (!knownReportIds.current.has(r.id)) {
            knownReportIds.current.add(r.id);
            const title = `New ${r.category} Complaint (#${r.id})`;
            const message = `${r.user_name || 'A citizen'} reported an issue at ${r.address || r.district || 'AP'}`;
            newNotifications.push({
              id: Date.now() + r.id,
              title,
              message,
              category: r.category,
              district: r.district || 'Andhra Pradesh',
              time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
            });
            addToast(message, 'info', title);
          }
        });
        if (newNotifications.length > 0) {
          setNotifications((prev) => [...newNotifications, ...prev]);
        }
      }

      if (manual) {
        addToast('Synced latest citizen complaints and field updates.', 'success', 'Data Refreshed');
      }
      setLoading(false);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      if (manual) addToast('Unable to refresh data from server.', 'error', 'Sync Error');
      setLoading(false);
    } finally {
      if (manual) setIsRefreshing(false);
    }
  }, [adminToken, selectedDistrict, addToast]);

  useEffect(() => {
    if (!adminToken) return;
    knownReportIds.current = new Set();
    isFirstFetch.current = true;
    setLoading(true);
    fetchData(false);

    let debounceTimer = null;
    const unsubRealtime = subscribeCivicRealtime((evt) => {
      if (!evt?.table || ['reports', 'users', 'staff', 'notifications'].includes(evt.table)) {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => fetchData(false), 200);
      }
    });

    const interval = setInterval(() => fetchData(false), 15000);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubRealtime();
      clearInterval(interval);
    };
  }, [adminToken, selectedDistrict, fetchData]);

  if (!adminToken || !adminUser) {
    return <AdminLogin onLogin={handleLogin} API_URL={API_URL} />;
  }

  const filteredReports = reports.filter((r) => {
    if (selectedDistrict === 'All Districts') return true;
    return (r.district || '').toLowerCase() === selectedDistrict.toLowerCase();
  });

  const totalComplaints = filteredReports.length;
  const pendingReview = filteredReports.filter((r) => r.status === 'Submitted').length;
  const inProgress = filteredReports.filter((r) => r.status === 'In Progress').length;
  const solvedCount = filteredReports.filter((r) => r.status === 'Solved' || r.status === 'Completed').length;
  const resolutionRate = totalComplaints > 0 ? `${Math.round((solvedCount / totalComplaints) * 100)}%` : '0%';

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  const thisMonthCount = filteredReports.filter((r) => {
    const d = new Date(r.created_at);
    return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
  }).length;

  const prevMonthCount = filteredReports.filter((r) => {
    const d = new Date(r.created_at);
    const pm = currentMonth === 0 ? 11 : currentMonth - 1;
    const py = currentMonth === 0 ? currentYear - 1 : currentYear;
    return d.getMonth() === pm && d.getFullYear() === py;
  }).length;

  const calculateTrend = () => {
    if (prevMonthCount === 0) {
      return thisMonthCount > 0 ? `+${thisMonthCount} new` : 'No change';
    }
    const diff = ((thisMonthCount - prevMonthCount) / prevMonthCount) * 100;
    return diff >= 0 ? `+${diff.toFixed(0)}%` : `${diff.toFixed(0)}%`;
  };

  const isSuperAdmin = adminUser?.role === 'super_admin';

  const navigateToComplaints = (status = 'All') => {
    setComplaintStatusPreset(status);
    setActiveTab('Complaints');
  };

  const geoPinnedCount = filteredReports.filter(
    (r) => (r.lat ?? r.latitude) != null && (r.lng ?? r.longitude) != null && (showResolvedOnMap || (r.status !== 'Solved' && r.status !== 'Completed'))
  ).length;

  const renderContent = () => {
    switch (activeTab) {
      case 'Dashboard':
        return (
          <>
            <div className="stats-grid">
              <StatCard
                title={selectedDistrict === 'All Districts' ? 'Total Complaints (State)' : `Total (${selectedDistrict})`}
                value={totalComplaints}
                icon={<FileText size={22} color="#059669" />}
                iconBg="#ecfdf5"
                trend={calculateTrend()}
                subtitle="vs last month"
                onClick={() => navigateToComplaints('All')}
              />
              <StatCard
                title="Pending Review"
                value={pendingReview}
                icon={<Clock size={22} color="#d97706" />}
                iconBg="#fffbeb"
                trend={pendingReview > 0 ? 'Needs Triage' : 'All Clear'}
                trendDanger={pendingReview > 0}
                subtitle="Awaiting assignment"
                onClick={() => navigateToComplaints('Submitted')}
              />
              <StatCard
                title="In Field Progress"
                value={inProgress}
                icon={<Activity size={22} color="#2563eb" />}
                iconBg="#eff6ff"
                trend={`${inProgress} active`}
                subtitle="Assigned to agents"
                onClick={() => navigateToComplaints('In Progress')}
              />
              <StatCard
                title="Resolved Issues"
                value={solvedCount}
                icon={<CheckCircle2 size={22} color="#059669" />}
                iconBg="#dcfce7"
                trend={resolutionRate}
                subtitle={`Completion rate · ${usersCount} citizens`}
                onClick={() => navigateToComplaints('Completed')}
              />
            </div>

            <div className="middle-grid">
              <div className="card">
                <div className="card-header" style={{ marginBottom: '0.85rem' }}>
                  <div>
                    <h2 className="card-title">
                      {selectedDistrict === 'All Districts'
                        ? 'Andhra Pradesh Live Issue Map'
                        : `${selectedDistrict} District Live Map`}
                    </h2>
                    <div className="card-subtitle">
                      {selectedDistrict === 'All Districts'
                        ? 'Click any of the 26 AP districts on the map to zoom in & view its complaints'
                        : 'Click any pin to inspect coordinates & original photos'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {isSuperAdmin && selectedDistrict !== 'All Districts' && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ padding: '0.28rem 0.65rem', fontSize: '0.75rem' }}
                        onClick={() => setSelectedDistrict('All Districts')}
                      >
                        &larr; All 26 Districts
                      </button>
                    )}
                    <button
                      type="button"
                      className={`filter-chip ${showResolvedOnMap ? 'active' : ''}`}
                      style={{ padding: '0.24rem 0.65rem', fontSize: '0.73rem' }}
                      onClick={() => setShowResolvedOnMap((v) => !v)}
                      title="Toggle solved complaints on map"
                    >
                      {showResolvedOnMap ? 'All Statuses' : 'Active Only'}
                    </button>
                    <span className="badge badge-others" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {geoPinnedCount} Geo-Pinned
                    </span>
                  </div>
                </div>
                <DashboardMap
                  reports={filteredReports}
                  selectedDistrict={selectedDistrict}
                  onSelectDistrict={isSuperAdmin ? (dist) => setSelectedDistrict(dist) : null}
                  showResolved={showResolvedOnMap}
                  API_URL={API_URL}
                />
              </div>

              <div className="card">
                <div className="card-header" style={{ marginBottom: '0.65rem' }}>
                  <div>
                    <h2 className="card-title">Department Share</h2>
                    <div className="card-subtitle">Active workload by municipal dept</div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '0.35rem 0.6rem', fontSize: '0.78rem' }}
                    onClick={() => setActiveTab('Departments')}
                  >
                    Manage <ArrowUpRight size={14} />
                  </button>
                </div>
                <DepartmentChart reports={filteredReports} />
              </div>
            </div>

            <RecentComplaints
              reports={filteredReports}
              API_URL={API_URL}
              limit={8}
              onViewAll={() => navigateToComplaints('All')}
              onRefresh={() => fetchData(false)}
              onToast={addToast}
            />
          </>
        );
      case 'Complaints':
        return (
          <ComplaintsView
            reports={filteredReports}
            API_URL={API_URL}
            initialStatus={complaintStatusPreset}
            onRefresh={() => fetchData(false)}
            onToast={addToast}
          />
        );
      case 'Categories':
        return <CategoriesView reports={filteredReports} />;
      case 'Departments':
        return (
          <DepartmentsView
            reports={filteredReports}
            API_URL={API_URL}
            selectedDistrict={selectedDistrict}
            onRefresh={() => fetchData(false)}
            onToast={addToast}
          />
        );
      case 'Users':
        return <UsersView API_URL={API_URL} reports={filteredReports} />;
      case 'Reports':
        return (
          <ReportsModule
            reports={filteredReports}
            API_URL={API_URL}
            onRefresh={() => fetchData(false)}
            onToast={addToast}
          />
        );
      case 'Analytics':
        return <AnalyticsModule reports={filteredReports} />;
      case 'Notifications':
        return (
          <NotificationsModule
            notifications={notifications}
            onClear={() => setNotifications([])}
            lastSyncedAt={lastSyncedAt}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="app-container">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          if (tab === 'Complaints') setComplaintStatusPreset('All');
          setActiveTab(tab);
        }}
        unreadCount={notifications.length}
        pendingCount={pendingReview}
        adminUser={adminUser}
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="main-content">
        <Header
          adminUser={adminUser}
          selectedDistrict={selectedDistrict}
          setSelectedDistrict={setSelectedDistrict}
          onLogout={handleLogout}
          onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
          onRefresh={() => fetchData(true)}
          isRefreshing={isRefreshing}
          activeTab={activeTab}
        />

        <div className="page-body">
          {loading ? (
            <div className="card" style={{ padding: '4rem 2rem', textAlign: 'center', alignItems: 'center' }}>
              <div
                className="spin"
                style={{
                  width: '34px',
                  height: '34px',
                  border: '3px solid #e2e8f0',
                  borderTopColor: '#10b981',
                  borderRadius: '50%',
                  marginBottom: '1rem'
                }}
              />
              <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>
                Loading Command Data...
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                Synchronizing district records and field updates
              </div>
            </div>
          ) : (
            renderContent()
          )}
        </div>
      </main>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {toasts.map((toast) => (
            <div key={toast.id} className="toast-item">
              <div style={{ marginTop: '2px', flexShrink: 0 }}>
                {toast.type === 'success' && <CheckCircle size={18} color="#34d399" />}
                {toast.type === 'error' && <AlertCircle size={18} color="#f87171" />}
                {toast.type === 'info' && <Bell size={18} color="#38bdf8" />}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                {toast.title && (
                  <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: '0.15rem' }}>
                    {toast.title}
                  </div>
                )}
                <div style={{ fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                  {toast.message}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '2px' }}
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default App;
