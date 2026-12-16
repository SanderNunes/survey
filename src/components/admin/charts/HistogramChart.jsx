import React from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartTooltip from './ChartTooltip';
import { SINGLE } from './palette';

/** bins: [{ label, count }]; colorOf(bin) lets a caller mark zones (e.g. GPS accuracy limits) with a text caption alongside. */
export default function HistogramChart({ bins, base, height = 200, colorOf, onBin }) {
  const data = bins.map((b) => ({ ...b, value: b.count, base, pct: base ? Math.round((b.count / base) * 1000) / 10 : undefined }));
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height }}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }} barCategoryGap={4}>
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} interval={0} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} content={<ChartTooltip labelOf={(d) => d.label} />} />
          <Bar dataKey="value" name="value" radius={[4, 4, 0, 0]} isAnimationActive={false} onClick={onBin ? (d) => onBin(d) : undefined} cursor={onBin ? 'pointer' : undefined}>
            {data.map((d, i) => <Cell key={d.label} fill={colorOf ? colorOf(d, i) : SINGLE} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
