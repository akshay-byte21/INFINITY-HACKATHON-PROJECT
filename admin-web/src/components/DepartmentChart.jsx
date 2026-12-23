import React from 'react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const COLOR_PALETTE = [
  '#10b981',
  '#3b82f6',
  '#f59e0b',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
  '#f97316',
  '#ec4899',
  '#6366f1',
  '#84cc16'
];

const DepartmentChart = ({ reports = [] }) => {
  const departments = {};
  reports.forEach((report) => {
    let dept = report.department || 'Unassigned';
    dept = dept.replace('Municipal Corporation', 'MC').replace('Department', 'Dept');
    departments[dept] = (departments[dept] || 0) + 1;
  });

  const total = reports.length;
  const data = Object.keys(departments).map((key, index) => ({
    name: key,
    value: departments[key],
    color: COLOR_PALETTE[index % COLOR_PALETTE.length],
    percentage: total > 0 ? ((departments[key] / total) * 100).toFixed(1) : '0'
  }));

  if (data.length === 0) {
    return (
      <div className="chart-container" style={{ height: '380px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
        No department distribution data yet.
      </div>
    );
  }

  const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      return (
        <div
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '0.6rem 0.85rem',
            borderRadius: '10px',
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.25)',
            fontSize: '0.82rem'
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: '0.15rem' }}>{item.name}</div>
          <div className="mono" style={{ color: '#cbd5e1' }}>
            {item.value} reports ({item.percentage}%)
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="chart-container" style={{ height: '400px' }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="42%"
            innerRadius={60}
            outerRadius={96}
            paddingAngle={3}
            cornerRadius={5}
            dataKey="value"
            stroke="none"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
          <Legend
            layout="horizontal"
            verticalAlign="bottom"
            align="center"
            iconType="circle"
            wrapperStyle={{ paddingTop: '10px', fontSize: '12px', fontWeight: 600 }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};

export default DepartmentChart;
