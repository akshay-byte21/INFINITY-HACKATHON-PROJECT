import React, { useState, useEffect, useMemo } from 'react';
import { Search, RotateCcw, AlertTriangle } from 'lucide-react';
import RecentComplaints from './RecentComplaints';

const ComplaintsView = ({ reports = [], API_URL, initialStatus = 'All', onRefresh, onToast }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatus || 'All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [unassignedOnly, setUnassignedOnly] = useState(false);

  useEffect(() => {
    setStatusFilter(initialStatus || 'All');
  }, [initialStatus]);

  const categories = useMemo(
    () => ['All', ...new Set(reports.map((r) => r.category).filter(Boolean))],
    [reports]
  );

  const counts = useMemo(() => {
    const submitted = reports.filter((r) => r.status === 'Submitted').length;
    const inProgress = reports.filter((r) => r.status === 'In Progress').length;
    const resolved = reports.filter((r) => r.status === 'Completed' || r.status === 'Solved').length;
    const unassigned = reports.filter((r) => !r.staff_name && r.status !== 'Completed' && r.status !== 'Solved').length;
    return { all: reports.length, submitted, inProgress, resolved, unassigned };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter === 'Completed') {
        if (r.status !== 'Completed' && r.status !== 'Solved') return false;
      } else if (statusFilter !== 'All' && r.status !== statusFilter) {
        return false;
      }

      if (categoryFilter !== 'All' && r.category !== categoryFilter) return false;
      if (unassignedOnly && (r.staff_name || r.status === 'Completed' || r.status === 'Solved')) return false;

      if (q) {
        const haystack = [
          `#${r.id}`,
          r.description,
          r.category,
          r.department,
          r.district,
          r.address,
          r.user_name,
          r.user_identifier,
          r.staff_name
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [reports, searchQuery, statusFilter, categoryFilter, unassignedOnly]);

  const hasActiveFilters = searchQuery || statusFilter !== 'All' || categoryFilter !== 'All' || unassignedOnly;

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setCategoryFilter('All');
    setUnassignedOnly(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Filter Toolbar Card */}
      <div className="card" style={{ gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 className="card-title">All Civic Complaints</h2>
            <div className="card-subtitle">
              Filter by status, department category, assignment state, or keyword search
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', minWidth: '250px' }}>
              <Search size={16} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-modern"
                placeholder="Search #id, issue, citizen, location..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ width: '100%', paddingLeft: '2.25rem' }}
              />
            </div>

            <select
              className="select-modern"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button type="button" className="btn btn-secondary" onClick={resetFilters}>
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Chips */}
        <div className="chip-group">
          {[
            { id: 'All', label: 'All Complaints', count: counts.all },
            { id: 'Submitted', label: 'Submitted', count: counts.submitted },
            { id: 'In Progress', label: 'In Progress', count: counts.inProgress },
            { id: 'Completed', label: 'Solved / Completed', count: counts.resolved }
          ].map((chip) => (
            <button
              key={chip.id}
              type="button"
              className={`filter-chip ${statusFilter === chip.id ? 'active' : ''}`}
              onClick={() => setStatusFilter(chip.id)}
            >
              <span>{chip.label}</span>
              <span
                className="mono"
                style={{
                  fontSize: '0.72rem',
                  padding: '0.05rem 0.42rem',
                  borderRadius: '999px',
                  background: statusFilter === chip.id ? 'rgba(255,255,255,0.18)' : '#f1f5f9',
                  color: statusFilter === chip.id ? '#ffffff' : '#475569'
                }}
              >
                {chip.count}
              </span>
            </button>
          ))}

          <button
            type="button"
            className={`filter-chip ${unassignedOnly ? 'active' : ''}`}
            onClick={() => setUnassignedOnly((v) => !v)}
            style={
              !unassignedOnly && counts.unassigned > 0
                ? { borderColor: '#fecaca', color: '#dc2626', background: '#fef2f2' }
                : undefined
            }
          >
            <AlertTriangle size={13} />
            <span>Unassigned ({counts.unassigned})</span>
          </button>
        </div>
      </div>

      {/* Results Table */}
      <RecentComplaints
        reports={filteredReports}
        API_URL={API_URL}
        title={hasActiveFilters ? `Filtered Results (${filteredReports.length})` : 'Complaint Registry'}
        onRefresh={onRefresh}
        onToast={onToast}
      />
    </div>
  );
};

export default ComplaintsView;
