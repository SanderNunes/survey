import React from 'react';
import { rampColor } from './palette';

/** matrix[row][col] counts. Drawn as SVG so it exports to PNG like the other charts. */
export default function HeatmapChart({ matrix, rowLabels, colLabels, max, onCell, unit = '' }) {
  const cw = 26; const ch = 22; const left = 44; const top = 18;
  const w = left + colLabels.length * cw; const h = top + rowLabels.length * ch;
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label="heatmap" className="max-w-none">
        {colLabels.map((c, j) => (j % 2 === 0 ? <text key={c} x={left + j * cw + cw / 2} y={12} textAnchor="middle" fontSize="10" fill="#6b7280">{c}</text> : null))}
        {rowLabels.map((r, i) => (
          <g key={r}>
            <text x={left - 6} y={top + i * ch + ch / 2 + 3} textAnchor="end" fontSize="11" fill="#374151">{r}</text>
            {matrix[i].map((v, j) => (
              <rect key={j} x={left + j * cw + 1} y={top + i * ch + 1} width={cw - 2} height={ch - 2} rx="3"
                fill={v === 0 ? '#f4f2fa' : rampColor(0.15 + 0.85 * (v / Math.max(1, max)))} stroke="#ffffff"
                onClick={onCell && v ? () => onCell(i, j) : undefined} style={{ cursor: onCell && v ? 'pointer' : undefined }}>
                <title>{`${r} ${colLabels[j]}: ${v}${unit}`}</title>
              </rect>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}
