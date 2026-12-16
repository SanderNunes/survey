import React, { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartLegend from './ChartLegend';
import ChartTooltip from './ChartTooltip';

/** Change over time: stacked areas, one per series. data: [{ label, <seriesKey>: count }] */
export default function TrendChart({ data, series, height = 220, labelOf = (d) => d.label }) {
  const [hidden, setHidden] = useState([]);
  const toggle = (k) => setHidden((h) => (h.includes(k) ? h.filter((x) => x !== k) : [...h, k]));
  const rows = data.map((d) => ({ ...d, shown: labelOf(d) }));
  return (
    <div className="space-y-2">
      <ChartLegend items={series.map((s) => ({ key: s.key, label: s.label, color: s.color }))} hidden={hidden} onToggle={toggle} />
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height }}>
          <AreaChart data={rows} margin={{ top: 6, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#eef0f3" vertical={false} />
            <XAxis dataKey="shown" tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#6b7280' }} tickLine={false} axisLine={false} />
            <Tooltip content={<ChartTooltip labelOf={(d) => d.shown} />} />
            {series.filter((s) => !hidden.includes(s.key)).map((s) => (
              <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stackId="a" stroke={s.color} fill={s.color} fillOpacity={0.28} strokeWidth={2} isAnimationActive={false} />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
