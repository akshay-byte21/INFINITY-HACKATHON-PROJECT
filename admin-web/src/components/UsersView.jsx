import React, { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import { ArrowLeft, Search, Users as UsersIcon, Award, FileText } from 'lucide-react';
import { subscribeCivicRealtime } from '../utils/realtimeClient';

const UsersView = ({ API_URL, reports = [] }) => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedUser, setSelectedUser] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');

  const fetchUsers = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/admin/users`);
      setUsers(response.data.users || []);
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  }, [API_URL]);

  useEffect(() => {
    fetchUsers();
    const unsub = subscribeCivicRealtime((evt) => {
      if (evt?.table === 'users' || evt?.table === 'reports') {
        fetchUsers();
      }
    });
    return unsub;
  }, [fetchUsers]);

  const formatDate = (dateString) => {
    if (!dateString) return '-';
    const d = new Date(dateString);
    return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
  };

  const totalPoints = useMemo(() => users.reduce((sum, u) => sum + (Number(u.points) || 0), 0), [users]);
  const activeReporters = useMemo(() => users.filter((u) => (Number(u.complaints_count) || 0) > 0).length, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = users.filter((user) => {
      if (!q) return true;
      return (
        (user.name || '').toLowerCase().includes(q) ||
        (user.identifier || '').toLowerCase().includes(q) ||
        (user.email || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'complaints') return (Number(b.complaints_count) || 0) - (Number(a.complaints_count) || 0);
      if (sortBy === 'points') return (Number(b.points) || 0) - (Number(a.points) || 0);
      return new Date(b.created_at) - new Date(a.created_at);
    });
  }, [users, searchQuery, sortBy]);

  if (loading) {
    return (
      <div className="card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
        Loading registered citizens...
      </div>
    );
  }

  if (selectedUser) {
    const userReports = reports.filter((r) => r.user_id === selectedUser.id);
    return (
      <div className="card">
        <div className="card-header" style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
            <button type="button" onClick={() => setSelectedUser(null)} className="btn btn-secondary" style={{ padding: '0.45rem 0.65rem' }}>
              <ArrowLeft size={16} />
              <span>Directory</span>
            </button>
            <div>
              <h2 className="card-title">{selectedUser.name || 'Citizen Reporter'}</h2>
              <div className="mono" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginTop: '0.15rem' }}>
                {selectedUser.identifier} {selectedUser.email ? `· ${selectedUser.email}` : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}>
            <span style={{ fontWeight: 700, color: '#b45309', backgroundColor: '#fef3c7', padding: '0.35rem 0.75rem', borderRadius: '999px', fontSize: '0.8rem' }}>
              ★ {selectedUser.points || 0} Civic Points
            </span>
            <span className="badge badge-others">{userReports.length} Reports</span>
          </div>
        </div>

        <h3 style={{ marginBottom: '0.85rem', color: 'var(--text-secondary)', fontSize: '0.84rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          Submitted Complaint History
        </h3>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Category</th>
                <th>Issue Description</th>
                <th>Department</th>
                <th>Status</th>
                <th>Assigned Agent</th>
                <th>Submitted</th>
              </tr>
            </thead>
            <tbody>
              {userReports.map((report) => (
                <tr key={report.id}>
                  <td className="mono" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>#{report.id}</td>
                  <td style={{ fontWeight: 600 }}>{report.category}</td>
                  <td style={{ maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={report.description}>
                    {report.description}
                  </td>
                  <td>{report.department || <span style={{ color: 'var(--text-muted)' }}>Unassigned</span>}</td>
                  <td>
                    <span className={`status-badge status-${(report.status || '').toLowerCase().replace(/\s+/g, '')}`}>
                      {report.status}
                    </span>
                  </td>
                  <td>{report.staff_name || <span style={{ color: 'var(--text-muted)' }}>-</span>}</td>
                  <td style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{formatDate(report.created_at)}</td>
                </tr>
              ))}
              {userReports.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '2rem' }}>
                    No complaints recorded in this district scope for {selectedUser.name || 'this citizen'}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div className="stat-card">
          <div className="stat-info">
            <h3>Registered Citizens</h3>
            <div className="stat-value">{users.length}</div>
          </div>
          <div className="stat-icon" style={{ backgroundColor: '#ecfdf5' }}>
            <UsersIcon size={20} color="#059669" />
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-info">
            <h3>Active Contributors</h3>
            <div className="stat-value">{activeReporters}</div>
          </div>
          <div className="stat-icon" style={{ backgroundColor: '#eff6ff' }}>
            <FileText size={20} color="#2563eb" />
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-info">
            <h3>Civic Points Awarded</h3>
            <div className="stat-value">{totalPoints}</div>
          </div>
          <div className="stat-icon" style={{ backgroundColor: '#fffbeb' }}>
            <Award size={20} color="#d97706" />
          </div>
        </div>
      </div>

      {/* Directory Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Citizen Directory</h2>
            <div className="card-subtitle">Verified accounts registered on the Citizen Reporter mobile app</div>
          </div>

          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', minWidth: '250px' }}>
              <Search size={16} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-modern"
                placeholder="Search name, phone, or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ width: '100%', paddingLeft: '2.25rem' }}
              />
            </div>

            <select className="select-modern" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="newest">Sort: Newest Joined</option>
              <option value="complaints">Sort: Most Complaints</option>
              <option value="points">Sort: Highest Points</option>
            </select>
          </div>
        </div>

        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Citizen Name</th>
                <th>Phone Number</th>
                <th>Reports</th>
                <th>Civic Points</th>
                <th>Joined Date</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user) => (
                <tr key={user.id}>
                  <td className="mono" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>#{user.id}</td>
                  <td>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{user.name || 'Anonymous'}</div>
                    {user.email && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{user.email}</div>}
                  </td>
                  <td className="mono" style={{ fontSize: '0.82rem' }}>{user.identifier}</td>
                  <td>
                    <span className="mono" style={{ fontWeight: 700, color: '#059669' }}>
                      {user.complaints_count || 0}
                    </span>
                  </td>
                  <td>
                    <span className="mono" style={{ fontWeight: 700, color: '#b45309', backgroundColor: '#fef3c7', padding: '0.22rem 0.6rem', borderRadius: '999px', fontSize: '0.76rem' }}>
                      ★ {user.points || 0}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>{formatDate(user.created_at)}</td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() => setSelectedUser(user)}
                      className="btn btn-secondary"
                      style={{ padding: '0.35rem 0.72rem', fontSize: '0.78rem' }}
                    >
                      View History
                    </button>
                  </td>
                </tr>
              ))}
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '2.5rem' }}>
                    No registered citizens match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default UsersView;
