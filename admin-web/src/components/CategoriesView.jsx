import React, { useMemo } from 'react';
import CategoryChart from './CategoryChart';
import { ListTree } from 'lucide-react';

const CategoriesView = ({ reports = [] }) => {
  const categoryStats = useMemo(() => {
    const map = {};
    reports.forEach((report) => {
      const cat = report.category || 'Others';
      if (!map[cat]) {
        map[cat] = { name: cat, total: 0, solved: 0, active: 0 };
      }
      map[cat].total += 1;
      if (report.status === 'Completed' || report.status === 'Solved') {
        map[cat].solved += 1;
      } else {
        map[cat].active += 1;
      }
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [reports]);

  const total = reports.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Category Distribution</h2>
            <div className="card-subtitle">Share of civic grievances across reported categories</div>
          </div>
          <span className="badge badge-others" style={{ fontWeight: 700 }}>
            <ListTree size={13} style={{ marginRight: '0.35rem' }} />
            {categoryStats.length} Active Categories
          </span>
        </div>
        <div style={{ height: '380px' }}>
          <CategoryChart reports={reports} />
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Category Breakdown Table</h2>
            <div className="card-subtitle">Detailed volume, resolution count, and percentage share</div>
          </div>
        </div>
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Total Complaints</th>
                <th>Active / Pending</th>
                <th>Solved</th>
                <th style={{ minWidth: '180px' }}>Share (%)</th>
              </tr>
            </thead>
            <tbody>
              {categoryStats.map((cat) => {
                const pct = total > 0 ? (cat.total / total) * 100 : 0;
                const cls = cat.name.toLowerCase().replace(/[^a-z0-9]/g, '');
                return (
                  <tr key={cat.name}>
                    <td>
                      <span className={`badge badge-${cls}`}>{cat.name}</span>
                    </td>
                    <td className="mono" style={{ fontWeight: 700 }}>{cat.total}</td>
                    <td className="mono" style={{ color: '#d97706', fontWeight: 600 }}>{cat.active}</td>
                    <td className="mono" style={{ color: '#059669', fontWeight: 600 }}>{cat.solved}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                        <div style={{ flex: 1, height: '8px', borderRadius: '999px', backgroundColor: '#f1f5f9', overflow: 'hidden' }}>
                          <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #10b981, #059669)', borderRadius: '999px' }} />
                        </div>
                        <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700, minWidth: '46px', textAlign: 'right' }}>
                          {pct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {categoryStats.length === 0 && (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                    No categorized complaints found.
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

export default CategoriesView;
