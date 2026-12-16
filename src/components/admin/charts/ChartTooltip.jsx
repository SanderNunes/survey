import React from 'react';

/** count, percentage and sample size, from the datum's own fields. */
export default function ChartTooltip({ active, payload, labelOf }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-gray-800">{labelOf ? labelOf(d) : d.label ?? d.name}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="text-gray-700">{p.name && p.name !== 'value' ? `${p.name}: ` : ''}{p.value}{d.pct !== undefined && d.pct !== null && payload.length === 1 ? ` (${d.pct}%)` : ''}</p>
      ))}
      {d.base !== undefined && <p className="text-gray-500">n = {d.base}</p>}
    </div>
  );
}
