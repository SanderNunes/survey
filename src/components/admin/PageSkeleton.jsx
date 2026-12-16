import React from 'react';

export default function PageSkeleton({ rows = 3, label }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="space-y-3 animate-pulse">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-20 rounded-xl bg-gray-200" />)}
      </div>
      {Array.from({ length: rows }, (_, i) => <div key={i} className="h-10 rounded-lg bg-gray-200" />)}
    </div>
  );
}
