import React from 'react';
import { Bar, BarChart, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartTooltip from './ChartTooltip';
import { NEUTRAL, OPERATOR_COLOR, SINGLE } from './palette';

/** One measure, many categories: magnitude is the bar length, identity is the label. */
export default function HorizontalBarChart({ data, onBar, labelOf = (d) => d.label }) {
  const items = data.map((d) => ({ ...d, shown: labelOf(d), fill: d.nonOperator ? NEUTRAL : (OPERATOR_COLOR[d.key] ?? SINGLE) }));
  const height = Math.max(120, items.length * 34 + 24);
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 480, height }}>
        <BarChart data={items} layout="vertical" margin={{ top: 0, right: 64, bottom: 0, left: 0 }} barCategoryGap={6}>
          <XAxis type="number" hide domain={[0, 'dataMax']} />
          <YAxis type="category" dataKey="shown" width={150} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: '#374151' }} interval={0} />
          <Tooltip cursor={{ fill: 'rgba(0,0,0,0.04)' }} content={<ChartTooltip labelOf={(d) => d.shown} />} />
          <Bar dataKey="value" name="value" radius={[0, 4, 4, 0]} isAnimationActive={false} onClick={onBar ? (d) => onBar(d) : undefined} cursor={onBar ? 'pointer' : undefined}>
            {items.map((d) => <Cell key={d.key} fill={d.fill} />)}
            <LabelList dataKey="value" position="right" formatter={(v) => v} style={{ fontSize: 12, fill: '#374151' }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
