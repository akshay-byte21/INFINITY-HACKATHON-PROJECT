import React, { useMemo } from 'react';
import {
  PieChart as PieChartIcon,
  TrendingUp,
  AlertTriangle,
  CheckCircle2,
  Building2,
  MapPin
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Cell
} from 'recharts';
import DepartmentChart from './DepartmentChart';

const AnalyticsModule = ({ reports = [] }) => {
  const analytics = useMemo(() => {
    if (!reports || reports.length === 0) return null;

    const categoryCounts = {};
    const deptCounts = {};
    const districtCounts = {};

    let submitted = 0;
    let inProgress = 0;
    let solved = 0;

    reports.forEach((r) => {
      const cat = r.category || 'Others';
      const dept = r.department || 'Unassigned';
      const dist = r.district || 'Unspecified';

      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
      deptCounts[dept] = (deptCounts[dept] || 0) + 1;
      districtCounts[dist] = (districtCounts[dist] || 0) + 1;

      if (r.status === 'Completed' || r.status === 'Solved') solved += 1;
      else if (r.status === 'In Progress') inProgress += 1;
      else submitted += 1;
    });

    const topCategory = Object.keys(categoryCounts).reduce((a, b) =>
      categoryCounts[a] > categoryCounts[b] ? a : b
    );
    const topDepartment = Object.keys(deptCounts).reduce((a, b) =>
      deptCounts[a] > deptCounts[b] ? a : b
    );
    const resolutionRate = ((solved / reports.length) * 100).toFixed(1);

    const statusBars = [
      { stage: 'Submitted', count: submitted, fill: '#f59e0b' },
      { stage: 'In Progress', count: inProgress, fill: '#3b82f6' },
      { stage: 'Resolved', count: solved, fill: '#10b981' }
    ];

    const topDistricts = Object.entries(districtCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    return {
      topCategory,
      topCategoryCount: categoryCounts[topCategory],
      topDepartment,
      topDeptCount: deptCounts[topDepartment],
      resolutionRate,
      solved,
      activeBacklog: submitted + inProgress,
      statusBars,
      topDistricts
    };
  }, [reports]);

  if (!analytics) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3.5rem', color: 'var(--text-secondary)' }}>
        <PieChartIcon size={40} style={{ margin: '0 auto 0.85rem', opacity: 0.35 }} />
        <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>No Live Analytics Available</div>
        <div style={{ fontSize: '0.85rem', marginTop: '0.25rem' }}>
          Submit complaints in the selected jurisdiction to generate real-time operational insights.
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Executive KPI Strip */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-info">
            <h3>Resolution Rate</h3>
            <div className="stat-value" style={{ color: '#059669' }}>{analytics.resolutionRate}%</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
              {analytics.solved} of {reports.length} issues closed
            </div>
          </div>
          <div className="stat-icon" style={{ backgroundColor: '#ecfdf5' }}>
            <CheckCircle2 size={20} color="#059669" />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <h3>Primary Issue Category</h3>
            <div className="stat-value" style={{ fontSize: '1.28rem', lineHeight: 1.3 }}>{analytics.topCategory}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
              {analytics.topCategoryCount} registered reports
            </div>
          </div>
          <div className="stat-icon" style={{ backgroundColor: '#fffbeb' }}>
            <AlertTriangle size={20} color="#d97706" />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <h3>Highest Load Dept</h3>
            <div className="stat-value" style={{ fontSize: '1.15rem', lineHeight: 1.3 }}>{analytics.topDepartment}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
              {analytics.topDeptCount} assigned tickets
            </div>
          </div>
          <div className="stat-icon" style={{ backgroundColor: '#eff6ff' }}>
            <Building2 size={20} color="#2563eb" />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-info">
            <h3>Active Backlog</h3>
            <div className="stat-value">{analytics.activeBacklog}</div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.4rem' }}>
              Submitted or In Field Progress
            </div>
          </div>
          <div className="stat-icon" style={{ backgroundColor: '#fef2f2' }}>
            <TrendingUp size={20} color="#dc2626" />
          </div>
        </div>
      </div>

      {/* Executive Summary Banner */}
      <div className="card" style={{ background: 'linear-gradient(135deg, #ecfdf5 0%, #f8fafc 100%)', borderColor: '#a7f3d0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#065f46', marginBottom: '0.75rem' }}>
          <TrendingUp size={20} />
          <h2 className="card-title" style={{ color: '#065f46' }}>AI Operational Intelligence Summary</h2>
        </div>
        <p style={{ color: '#064e3b', lineHeight: 1.65, fontSize: '0.96rem', marginBottom: '1rem' }}>
          In the active scope, the highest volume of citizen reports falls under <strong>{analytics.topCategory}</strong> ({analytics.topCategoryCount} issues), concentrating operational demand on <strong>{analytics.topDepartment}</strong>.
        </p>
        <div style={{ backgroundColor: '#ffffff', padding: '1rem 1.15rem', borderRadius: '12px', borderLeft: '4px solid #f59e0b', border: '1px solid #e2e8f0', borderLeftWidth: '4px', borderLeftColor: '#f59e0b' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#b45309', fontWeight: 700, fontSize: '0.88rem', marginBottom: '0.35rem' }}>
            <AlertTriangle size={15} /> Recommended Resource Focus
          </div>
          <p style={{ color: '#334155', lineHeight: 1.55, fontSize: '0.88rem', margin: 0 }}>
            With an overall resolution rate of <strong>{analytics.resolutionRate}%</strong> and <strong>{analytics.activeBacklog}</strong> open tickets, prioritizing field agent dispatch within <strong>{analytics.topDepartment}</strong> will deliver the fastest reduction in civic backlog.
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="middle-grid">
        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Pipeline Stage Breakdown</h2>
              <div className="card-subtitle">Current distribution from submission to closure</div>
            </div>
          </div>
          <div style={{ height: '320px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.statusBars} margin={{ top: 15, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="stage" tick={{ fontSize: 12, fontWeight: 600, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#f8fafc' }}
                  contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 10px 25px rgba(15,23,42,0.1)' }}
                />
                <Bar dataKey="count" radius={[10, 10, 0, 0]} maxBarSize={70}>
                  {analytics.statusBars.map((entry) => (
                    <Cell key={entry.stage} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* District Concentration */}
          <div style={{ marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)', letterSpacing: '0.04em', marginBottom: '0.65rem' }}>
              Active Jurisdictions Ranked
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {analytics.topDistricts.map(([dist, cnt]) => {
                const pct = Math.round((cnt / reports.length) * 100);
                return (
                  <div key={dist} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.82rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', minWidth: '150px', fontWeight: 600, color: '#0f172a' }}>
                      <MapPin size={13} color="#059669" /> {dist}
                    </span>
                    <div style={{ flex: 1, height: '7px', borderRadius: '999px', background: '#f1f5f9', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: '#10b981', borderRadius: '999px' }} />
                    </div>
                    <span className="mono" style={{ fontWeight: 700, color: '#475569', minWidth: '48px', textAlign: 'right' }}>
                      {cnt} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Department Workload</h2>
              <div className="card-subtitle">Proportional split across municipal units</div>
            </div>
          </div>
          <DepartmentChart reports={reports} />
        </div>
      </div>
    </div>
  );
};

export default AnalyticsModule;
