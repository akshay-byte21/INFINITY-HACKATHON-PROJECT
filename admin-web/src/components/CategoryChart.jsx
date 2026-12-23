import React from 'react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const COLOR_PALETTE = [
  '#10b981', // Emerald
  '#3b82f6', // Blue
  '#f59e0b', // Amber
  '#ef4444', // Red
  '#8b5cf6', // Violet
  '#14b8a6', // Teal
  '#ec4899', // Pink
  '#f97316', // Orange
  '#6366f1', // Indigo
  '#84cc16'  // Lime
];

const CategoryChart = ({ reports = [] }) => {
  const categories = {};
  reports.forEach((report) => {
    const cat = report.category || 'Others';
    categories[cat] = (categories[cat] || 0) + 1;
  });

  const total = reports.length;
  const data = Object.keys(categories).map((key, index) => ({
    name: key,
    value: categories[key],
    color: COLOR_PALETTE[index % COLOR_PALETTE.length],
    percentage: total > 0 ? ((categories[key] / total) * 100).toFixed(1) : '0'
  }));

  if (data.length === 0) {
    return (
      <div className="chart-container" style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
        No category records to visualize yet.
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
    <div className="chart-container" style={{ position: 'relative' }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="45%"
            innerRadius={64}
            outerRadius={106}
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
            wrapperStyle={{ paddingTop: '12px', fontSize: '12px', fontWeight: 600 }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};

export default CategoryChart;
