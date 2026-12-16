import React from 'react';

/** Plain CSS horizontal bar (no chart library). */
export default function Bar({ label, count, pct, onClick, tone = 'bg-primary' }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} className={`w-full text-left ${onClick ? 'hover:bg-gray-50 rounded-lg' : ''} p-1`}>
      <div className="flex justify-between gap-2 text-sm">
        <span className="text-gray-800">{label}</span>
        <span className="text-gray-600 whitespace-nowrap">{count}{pct !== undefined ? ` · ${pct}%` : ''}</span>
      </div>
      <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
        <div className={`h-full ${tone}`} style={{ width: `${Math.min(100, pct ?? 0)}%` }} />
      </div>
    </Tag>
  );
}
