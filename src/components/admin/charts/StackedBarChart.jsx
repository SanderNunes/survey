import React, { useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartLegend from './ChartLegend';
import ChartTooltip from './ChartTooltip';

/**
 * Horizontal stacked bars. rows: [{ name, <seriesKey>: count, ... }]. `percent` shows each row as 100%
 * (row base = sum of the row); segments are separated by a surface-coloured gap.
 */
export default function StackedBarChart({ rows, series, percent = false, onSegment, grouped = false }) {
  const [hidden, setHidden] = useState([]);
  const toggle = (k) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]));
  const data = rows.map((r) => ({ ...r, base: series.reduce((s, x) => s + (r[x.key] ?? 0), 0) }));
  const height = Math.max(100, rows.length * (grouped ? 28 * series.length : 40) + 40);
  return (
    <div className="space-y-2">
      <ChartLegend items={series.map((s) => ({ key: s.key, label: s.label, color: s.color }))} hidden={hidden} onToggle={toggle} />
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height }}>
          <BarChart data={data} layout="vertical" stackOffset={percent ? 'expand' : 'none'} margin={{ top: 0, right: 16, bottom: 0, left: 0 }} barCategoryGap={8}>
            <XAxis type="number" tickFormatter={percent ? (v) => `${Math.round(v * 100)}%` : undefined} tick={{ fontSize: 11, fill: '#6b7280' }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: '#374151' }} axisLine={false} tickLine={false} interval={0} />
            <Tooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} content={<ChartTooltip labelOf={(d) => d.name} />} />
            {series.filter((s) => !hidden.includes(s.key)).map((s) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} stackId={grouped ? undefined : 'a'} fill={s.color} stroke="#ffffff" strokeWidth={grouped ? 0 : 2} isAnimationActive={false}
                onClick={onSegment ? (d) => onSegment(d, s) : undefined} cursor={onSegment ? 'pointer' : undefined} radius={grouped ? [0, 4, 4, 0] : 0} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
