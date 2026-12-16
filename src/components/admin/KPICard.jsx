import React from 'react';

/** Number tile in the existing admin card style. `value` null = unknown (shown as an em dash), never 0. */
export default function KPICard({ label, value, hint }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{label}</p>
      <p className="text-2xl sm:text-3xl font-bold mt-1 text-gray-900">{value ?? '—'}</p>
      {hint && <p className="text-xs text-gray-400 mt-0.5">{hint}</p>}
    </div>
  );
}
