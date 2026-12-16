import React from 'react';

/** Legend with direct values; entries toggle by keyboard. Colour is never the only identifier. */
export default function ChartLegend({ items, hidden = [], onToggle }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-700 list-none p-0 m-0">
      {items.map((it) => {
        const off = hidden.includes(it.key);
        const body = (<><span aria-hidden="true" className="inline-block w-2.5 h-2.5 rounded-sm mr-1.5 align-middle" style={{ background: off ? '#e5e7eb' : it.color }} />{it.label}{it.value !== undefined && <span className="text-gray-500"> · {it.value}</span>}</>);
        return (
          <li key={it.key}>
            {onToggle
              ? <button type="button" aria-pressed={!off} onClick={() => onToggle(it.key)} className={`rounded px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${off ? 'line-through text-gray-400' : ''}`}>{body}</button>
              : <span>{body}</span>}
          </li>
        );
      })}
    </ul>
  );
}
