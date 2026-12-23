import React, { useState, useMemo } from 'react';
import { Download, Filter, Printer, Search, RotateCcw } from 'lucide-react';
import RecentComplaints from './RecentComplaints';

const ReportsModule = ({ reports = [], API_URL, onRefresh, onToast }) => {
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((report) => {
      if (statusFilter !== 'All' && report.status !== statusFilter) return false;
      if (categoryFilter !== 'All' && report.category !== categoryFilter) return false;

      if (dateFrom) {
        const start = new Date(dateFrom);
        start.setHours(0, 0, 0, 0);
        if (new Date(report.created_at) < start) return false;
      }
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        if (new Date(report.created_at) > end) return false;
      }

      if (q) {
        const match = [report.description, report.address, report.district, report.department, report.user_name]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!match.includes(q)) return false;
      }
      return true;
    });
  }, [reports, statusFilter, categoryFilter, searchQuery, dateFrom, dateTo]);

  const exportToCSV = () => {
    const headers = ['ID', 'Category', 'Description', 'Department', 'District', 'Location', 'Status', 'Assigned Agent', 'Reported By', 'Date'];
    const csvContent = [
      headers.join(','),
      ...filteredReports.map((r) =>
        [
          r.id,
          `"${r.category || ''}"`,
          `"${(r.description || '').replace(/"/g, '""')}"`,
          `"${r.department || ''}"`,
          `"${r.district || 'Andhra Pradesh'}"`,
          `"${(r.address || '').replace(/"/g, '""')}"`,
          r.status,
          `"${r.staff_name || 'Unassigned'}"`,
          `"${r.user_name || r.user_identifier || 'Anonymous'}"`,
          `"${new Date(r.created_at).toLocaleString()}"`
        ].join(',')
      )
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `ap_civic_reports_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    if (onToast) {
      onToast(`Exported ${filteredReports.length} filtered complaint rows to CSV.`, 'success', 'CSV Downloaded');
    }
  };

  const uniqueCategories = [...new Set(reports.map((r) => r.category).filter(Boolean))];
  const uniqueStatuses = [...new Set(reports.map((r) => r.status).filter(Boolean))];
  const hasFilters = statusFilter !== 'All' || categoryFilter !== 'All' || searchQuery || dateFrom || dateTo;

  const resetFilters = () => {
    setStatusFilter('All');
    setCategoryFilter('All');
    setSearchQuery('');
    setDateFrom('');
    setDateTo('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Reports & Executive Export</h2>
            <div className="card-subtitle">
              Filter live complaint records by status, category, or date range and export for official review
            </div>
          </div>

          <div className="no-print" style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => window.print()} className="btn btn-secondary">
              <Printer size={16} />
              <span>Print / PDF</span>
            </button>
            <button type="button" onClick={exportToCSV} className="btn btn-primary" disabled={filteredReports.length === 0}>
              <Download size={16} />
              <span>Export CSV ({filteredReports.length})</span>
            </button>
          </div>
        </div>

        <div
          className="no-print"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
            gap: '0.85rem',
            padding: '1rem',
            backgroundColor: '#f8fafc',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            alignItems: 'end'
          }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
              Keyword
            </label>
            <div style={{ position: 'relative' }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-modern"
                placeholder="Search description, address..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ width: '100%', paddingLeft: '2.1rem' }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
              <Filter size={12} /> Status
            </label>
            <select className="select-modern" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ width: '100%' }}>
              <option value="All">All Statuses</option>
              {uniqueStatuses.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
              Category
            </label>
            <select className="select-modern" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} style={{ width: '100%' }}>
              <option value="All">All Categories</option>
              {uniqueCategories.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
              From Date
            </label>
            <input type="date" className="input-modern" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} style={{ width: '100%' }} />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem', textTransform: 'uppercase' }}>
              To Date
            </label>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <input type="date" className="input-modern" value={dateTo} onChange={(e) => setDateTo(e.target.value)} style={{ width: '100%' }} />
              {hasFilters && (
                <button type="button" onClick={resetFilters} className="btn btn-secondary" title="Reset filters" style={{ padding: '0.5rem 0.65rem' }}>
                  <RotateCcw size={15} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <RecentComplaints
        reports={filteredReports}
        API_URL={API_URL}
        title={`Export Preview (${filteredReports.length} records)`}
        onRefresh={onRefresh}
        onToast={onToast}
      />
    </div>
  );
};

export default ReportsModule;
