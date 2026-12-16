import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import ChartLegend from './ChartLegend';
import ChartTooltip from './ChartTooltip';
import { colorFor } from './palette';

/** For single-choice questions whose categories add up to 100% of respondents. Never for multiple choice. */
export default function DonutChart({ data, centerLabel, height = 220, onSlice, labelOf = (d) => d.label }) {
  const items = data.map((d, i) => ({ ...d, color: colorFor(d, i), shown: labelOf(d) }));
  return (
    <div className="flex flex-col sm:flex-row items-center gap-3">
      <div className="relative w-full sm:w-1/2" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 300, height }}>
          <PieChart>
            <Pie data={items} dataKey="value" nameKey="shown" innerRadius="58%" outerRadius="88%" paddingAngle={2} stroke="#ffffff" strokeWidth={2}
              onClick={onSlice ? (d) => onSlice(d) : undefined} isAnimationActive={false} cursor={onSlice ? 'pointer' : undefined}>
              {items.map((d) => <Cell key={d.key} fill={d.color} />)}
            </Pie>
            <Tooltip content={<ChartTooltip labelOf={(d) => d.shown} />} />
          </PieChart>
        </ResponsiveContainer>
        {centerLabel !== undefined && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center">
            <span className="text-2xl font-bold text-gray-900">{centerLabel}</span>
          </div>
        )}
      </div>
      <div className="sm:w-1/2 w-full">
        <ul className="space-y-1 list-none p-0 m-0">
          {items.map((d) => (
            <li key={d.key}>
              <button type="button" disabled={!onSlice || d.value === 0} onClick={() => onSlice?.(d)}
                className="w-full flex items-center gap-2 text-sm text-left rounded px-1 py-0.5 enabled:hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: d.color }} />
                <span className="flex-1 text-gray-800">{d.shown}</span>
                <span className="text-gray-600 whitespace-nowrap">{d.value}{d.pct !== undefined && d.pct !== null ? ` · ${d.pct}%` : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
export { ChartLegend };
