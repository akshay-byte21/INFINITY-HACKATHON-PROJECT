import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { ArrowLeft, User, Phone, Plus, Check, X, MapPin, Building2, Shield } from 'lucide-react';
import { AP_DISTRICTS } from '../data/apDistricts';
import { subscribeCivicRealtime } from '../utils/realtimeClient';

const DepartmentsView = ({
  reports = [],
  API_URL,
  selectedDistrict = 'All Districts',
  onRefresh = null,
  onToast = null
}) => {
  const [staff, setStaff] = useState([]);
  const [selectedDept, setSelectedDept] = useState(null);
  const [deptStatusFilter, setDeptStatusFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentPhone, setNewAgentPhone] = useState('');
  const [newAgentDistrict, setNewAgentDistrict] = useState(
    selectedDistrict !== 'All Districts' ? selectedDistrict : 'Visakhapatnam'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (selectedDistrict && selectedDistrict !== 'All Districts') {
      setNewAgentDistrict(selectedDistrict);
    }
  }, [selectedDistrict]);

  const fetchStaff = useCallback(async () => {
    try {
      const response = await axios.get(`${API_URL}/admin/staff`);
      setStaff(response.data.staff || []);
    } catch (error) {
      console.error('Error fetching staff:', error);
    }
  }, [API_URL]);

  useEffect(() => {
    fetchStaff();
    const unsub = subscribeCivicRealtime((evt) => {
      if (evt?.table === 'staff' || evt?.table === 'reports') {
        fetchStaff();
      }
    });
    return unsub;
  }, [fetchStaff]);

  const handleAssign = async (reportId, staffId) => {
    try {
      await axios.post(`${API_URL}/admin/reports/${reportId}/assign`, { staff_id: staffId });
      if (onToast) onToast(`Field agent assigned to Complaint #${reportId}.`, 'success', 'Dispatch Confirmed');
      await fetchStaff();
      if (onRefresh) await onRefresh();
    } catch (error) {
      console.error('Error assigning staff:', error);
      if (onToast) onToast('Failed to assign staff member.', 'error', 'Assignment Error');
      else alert('Failed to assign staff');
    }
  };

  const handleCreateAgent = async (e) => {
    e.preventDefault();
    const cleanedPhone = newAgentPhone.replace(/\D/g, '');
    if (!newAgentName.trim()) {
      if (onToast) onToast('Please enter the agent full name.', 'error', 'Validation Error');
      return;
    }
    if (cleanedPhone.length !== 10) {
      if (onToast) onToast('Phone number must be exactly 10 digits.', 'error', 'Validation Error');
      return;
    }

    setIsSubmitting(true);
    try {
      await axios.post(`${API_URL}/admin/staff`, {
        name: newAgentName.trim(),
        phone: cleanedPhone,
        department: selectedDept,
        district: newAgentDistrict
      });
      if (onToast) {
        onToast(`${newAgentName} onboarded to ${newAgentDistrict} (${selectedDept}).`, 'success', 'Agent Registered');
      }
      setNewAgentName('');
      setNewAgentPhone('');
      setShowAddModal(false);
      await fetchStaff();
    } catch (err) {
      console.error('Error creating agent:', err);
      const msg = err.response?.data?.error || 'Failed to create agent';
      if (onToast) onToast(msg, 'error', 'Registration Failed');
      else alert(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredReports = reports.filter((r) => {
    if (!selectedDistrict || selectedDistrict === 'All Districts') return true;
    return (r.district || '').toLowerCase() === selectedDistrict.toLowerCase();
  });

  const normalize = (str) => (str || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');

  const departments = {};
  filteredReports.forEach((report) => {
    const dept = report.department || 'Unassigned';
    if (!departments[dept]) {
      departments[dept] = { total: 0, solved: 0, pending: 0 };
    }
    departments[dept].total += 1;
    if (report.status === 'Completed' || report.status === 'Solved') {
      departments[dept].solved += 1;
    } else {
      departments[dept].pending += 1;
    }
  });

  const getDeptStaffCount = (deptName) => {
    const normSelected = normalize(deptName);
    return staff.filter((s) => {
      const matchesDept = normalize(s.department) === normSelected || normalize(s.department).includes(normSelected);
      if (!matchesDept) return false;
      if (!selectedDistrict || selectedDistrict === 'All Districts') return true;
      return (s.district || '').toLowerCase() === selectedDistrict.toLowerCase();
    }).length;
  };

  if (selectedDept) {
    const normSelected = normalize(selectedDept);
    let deptStaff = staff.filter((s) => {
      const matchesDept = normalize(s.department) === normSelected || normalize(s.department).includes(normSelected);
      if (!matchesDept) return false;
      if (!selectedDistrict || selectedDistrict === 'All Districts') return true;
      return (s.district || '').toLowerCase() === selectedDistrict.toLowerCase();
    });

    if (deptStaff.length === 0 && (!selectedDistrict || selectedDistrict === 'All Districts')) {
      deptStaff = staff;
    }

    const deptReports = filteredReports
      .filter((r) => (r.department || 'Unassigned') === selectedDept)
      .filter((r) => {
        if (deptStatusFilter === 'Unassigned') return !r.staff_name;
        if (deptStatusFilter === 'In Progress') return r.status === 'In Progress';
        if (deptStatusFilter === 'Completed') return r.status === 'Completed' || r.status === 'Solved';
        return true;
      });

    return (
      <div className="card">
        <div className="card-header" style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
            <button
              type="button"
              onClick={() => {
                setSelectedDept(null);
                setDeptStatusFilter('All');
              }}
              className="btn btn-secondary"
              style={{ padding: '0.45rem 0.65rem' }}
            >
              <ArrowLeft size={16} />
              <span>All Depts</span>
            </button>
            <div>
              <h2 className="card-title">{selectedDept}</h2>
              <div style={{ fontSize: '0.8rem', color: '#047857', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.15rem' }}>
                <MapPin size={13} /> {selectedDistrict} · {deptStaff.length} Field Agents Available
              </div>
            </div>
          </div>

          <button type="button" onClick={() => setShowAddModal(true)} className="btn btn-primary">
            <Plus size={16} />
            <span>Onboard Agent</span>
          </button>
        </div>

        <div className="dept-detail-grid">
          {/* Agents Roster */}
          <div>
            <h3 style={{ margin: '0 0 0.85rem', color: 'var(--text-secondary)', fontSize: '0.84rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Field Roster ({deptStaff.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              {deptStaff.map((s) => (
                <div
                  key={s.id}
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: '12px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#0f172a' }}>
                      <div style={{ width: '28px', height: '28px', borderRadius: '8px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <User size={14} />
                      </div>
                      <span>{s.name}</span>
                    </div>
                    <span style={{ fontSize: '0.72rem', backgroundColor: '#e2e8f0', color: '#334155', padding: '0.16rem 0.5rem', borderRadius: '999px', fontWeight: 700 }}>
                      {s.district || 'General'}
                    </span>
                  </div>
                  <div className="mono" style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.78rem', color: 'var(--text-secondary)', paddingLeft: '2.25rem' }}>
                    <Phone size={12} />
                    <span>{s.phone || 'No phone registered'}</span>
                  </div>
                </div>
              ))}
              {deptStaff.length === 0 && (
                <div style={{ color: 'var(--text-secondary)', padding: '1.5rem 1rem', textAlign: 'center', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px dashed #cbd5e1', fontSize: '0.84rem' }}>
                  No field agents registered in {selectedDistrict} for this department yet.
                </div>
              )}
            </div>
          </div>

          {/* Workload Table */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.6rem' }}>
              <h3 style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.84rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Department Queue ({deptReports.length})
              </h3>
              <div className="chip-group">
                {['All', 'Unassigned', 'In Progress', 'Completed'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`filter-chip ${deptStatusFilter === st ? 'active' : ''}`}
                    style={{ padding: '0.28rem 0.65rem', fontSize: '0.74rem' }}
                    onClick={() => setDeptStatusFilter(st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="table-container">
              <table>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Description</th>
                    <th>Status</th>
                    <th>Assigned Agent</th>
                    <th>Dispatch</th>
                  </tr>
                </thead>
                <tbody>
                  {deptReports.map((report) => (
                    <tr key={report.id}>
                      <td className="mono" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>#{report.id}</td>
                      <td style={{ maxWidth: '210px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }} title={report.description}>
                        {report.description}
                      </td>
                      <td>
                        <span className={`status-badge status-${(report.status || '').toLowerCase().replace(/\s+/g, '')}`}>
                          {report.status}
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>
                        {report.staff_name || <span style={{ color: '#dc2626' }}>Unassigned</span>}
                      </td>
                      <td>
                        {report.staff_name ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.22rem', fontSize: '0.74rem', padding: '0.2rem 0.55rem', backgroundColor: '#dcfce7', color: '#15803d', borderRadius: '999px', fontWeight: 700 }}>
                              <Check size={12} /> Assigned
                            </span>
                            {deptStaff.filter((s) => s.name !== report.staff_name && s.id !== report.assigned_staff_id).length > 0 && (
                              <select
                                className="select-modern"
                                style={{ padding: '0.26rem 0.45rem', fontSize: '0.76rem' }}
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) handleAssign(report.id, e.target.value);
                                }}
                              >
                                <option value="" disabled>Reassign...</option>
                                {deptStaff
                                  .filter((s) => s.name !== report.staff_name && s.id !== report.assigned_staff_id)
                                  .map((s) => (
                                    <option key={s.id} value={s.id}>{s.name}</option>
                                  ))}
                              </select>
                            )}
                          </div>
                        ) : deptStaff.length > 0 ? (
                          <select
                            className="select-modern"
                            style={{ padding: '0.32rem 0.55rem', borderColor: '#10b981', color: '#047857', fontWeight: 700, fontSize: '0.78rem' }}
                            value=""
                            onChange={(e) => {
                              if (e.target.value) handleAssign(report.id, e.target.value);
                            }}
                          >
                            <option value="" disabled>Assign Agent...</option>
                            {deptStaff.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.district || 'General'})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Onboard agent first</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {deptReports.length === 0 && (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: '2rem' }}>
                        No complaints in {selectedDept} matching this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Add Agent Modal */}
        {showAddModal && (
          <div className="modal-overlay" onClick={() => setShowAddModal(false)}>
            <div className="modal-panel" style={{ maxWidth: '430px', padding: '1.65rem' }} onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 800 }}>Onboard Field Agent</h3>
                <button type="button" onClick={() => setShowAddModal(false)} className="btn btn-ghost" style={{ padding: '0.35rem' }}>
                  <X size={18} />
                </button>
              </div>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '1.2rem', lineHeight: 1.5 }}>
                Register an officer for <strong>{selectedDept}</strong>. Their 10-digit mobile number acts as their Agent App login ID.
              </p>

              <form onSubmit={handleCreateAgent}>
                <div style={{ marginBottom: '0.95rem' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Agent Full Name
                  </label>
                  <input
                    type="text"
                    required
                    className="input-modern"
                    placeholder="e.g. Ramesh Kumar"
                    value={newAgentName}
                    onChange={(e) => setNewAgentName(e.target.value)}
                    style={{ width: '100%' }}
                  />
                </div>

                <div style={{ marginBottom: '0.95rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Phone Number (Login ID)</label>
                    <span className="mono" style={{ fontSize: '0.74rem', color: newAgentPhone.length === 10 ? '#059669' : 'var(--text-muted)', fontWeight: 700 }}>
                      {newAgentPhone.length}/10
                    </span>
                  </div>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    className="input-modern"
                    placeholder="10-digit mobile number"
                    value={newAgentPhone}
                    onChange={(e) => setNewAgentPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    style={{ width: '100%' }}
                  />
                </div>

                <div style={{ marginBottom: '0.95rem' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    District Jurisdiction
                  </label>
                  <select
                    className="select-modern"
                    value={newAgentDistrict}
                    onChange={(e) => setNewAgentDistrict(e.target.value)}
                    style={{ width: '100%' }}
                  >
                    {AP_DISTRICTS.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name} ({d.hq})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ marginBottom: '1.4rem' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Department
                  </label>
                  <input
                    type="text"
                    disabled
                    className="input-modern"
                    value={selectedDept}
                    style={{ width: '100%', backgroundColor: '#f8fafc', color: '#64748b' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setShowAddModal(false)}>
                    Cancel
                  </button>
                  <button type="submit" disabled={isSubmitting} className="btn btn-primary">
                    {isSubmitting ? 'Creating...' : 'Create Agent'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  const deptEntries = Object.entries(departments).sort((a, b) => b[1].total - a[1].total);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Jurisdiction Banner */}
      <div className="card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 className="card-title">Municipal Departments</h2>
          <div className="card-subtitle">
            Active Jurisdiction: <strong style={{ color: '#047857' }}>{selectedDistrict}</strong> · {deptEntries.length} active departments · {staff.length} total field agents
          </div>
        </div>
        <span className="live-pill">
          <Shield size={13} /> Click a department to dispatch agents
        </span>
      </div>

      {deptEntries.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)' }}>
          No department workload recorded for {selectedDistrict} yet.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1.15rem' }}>
          {deptEntries.map(([dept, stats]) => {
            const pct = stats.total > 0 ? Math.round((stats.solved / stats.total) * 100) : 0;
            const agentCount = getDeptStaffCount(dept);

            return (
              <div
                key={dept}
                className="card"
                onClick={() => setSelectedDept(dept)}
                style={{ cursor: 'pointer', transition: 'transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease', gap: '1rem' }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-3px)';
                  e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                  e.currentTarget.style.borderColor = '#a7f3d0';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = 'var(--shadow-sm)';
                  e.currentTarget.style.borderColor = 'var(--border-color)';
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                  <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Building2 size={20} />
                  </div>
                  <span className="badge badge-others" style={{ fontWeight: 700 }}>
                    {agentCount} {agentCount === 1 ? 'Agent' : 'Agents'}
                  </span>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 0.35rem', fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>{dept}</h3>
                  <div style={{ display: 'flex', gap: '0.85rem', fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    <span>{stats.total} Total</span>
                    <span style={{ color: '#d97706' }}>{stats.pending} Active</span>
                    <span style={{ color: '#059669' }}>{stats.solved} Solved</span>
                  </div>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', fontWeight: 700, marginBottom: '0.35rem', color: 'var(--text-secondary)' }}>
                    <span>Resolution Progress</span>
                    <span className="mono" style={{ color: '#059669' }}>{pct}%</span>
                  </div>
                  <div style={{ height: '7px', borderRadius: '999px', background: '#f1f5f9', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #10b981, #059669)', borderRadius: '999px' }} />
                  </div>
                </div>

                <div style={{ color: '#059669', fontSize: '0.82rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.25rem', borderTop: '1px solid var(--border-subtle)' }}>
                  <span>Manage Agents & Tasks</span>
                  <span>&rarr;</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default DepartmentsView;
