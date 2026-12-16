import React from 'react';

export const formatNumber = (value) => new Intl.NumberFormat().format(value || 0);

export function pct(done, target) {
  if (!target) return 0;
  return Math.min(100, Math.max(0, Math.round((done / target) * 100)));
}

export function StatCard({ icon, label, value, sub, tone = 'primary' }) {
  const tones = {
    primary: 'bg-primary/10 text-primary',
    green: 'bg-green-100 text-green-700',
    amber: 'bg-amber-100 text-amber-700',
  };

  return (
    <div className="min-w-0 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold uppercase tracking-wide text-gray-400" title={label}>
            {label}
          </p>
          <p className="mt-1 text-3xl font-bold leading-none text-gray-900">{value}</p>
          {sub && <p className="mt-1 truncate text-xs text-gray-500" title={sub}>{sub}</p>}
        </div>
        <div className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg ${tones[tone] || tones.primary}`}>
          {icon}
        </div>
      </div>
    </div>
  );
}

export function StatusPill({ children, icon, className }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${className}`}>
      {icon}
      {children}
    </span>
  );
}

export function ProgressRow({ name, done, target, muted = false, max }) {
  // `target` undefined => counts only: bar is relative to `max` (largest sibling) and no "/target".
  const value = target === undefined ? pct(done, max) : pct(done, target);
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-3 text-xs">
        <span className={`truncate font-semibold ${muted ? 'text-gray-500' : 'text-gray-700'}`} title={name}>
          {name}
        </span>
        <span className="flex-shrink-0 text-gray-500">{target === undefined ? formatNumber(done) : `${formatNumber(done)}/${formatNumber(target)}`}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-gray-100">
        <div
          className={`h-full rounded-full transition-all duration-300 ${muted ? 'bg-gray-300' : 'bg-primary'}`}
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

