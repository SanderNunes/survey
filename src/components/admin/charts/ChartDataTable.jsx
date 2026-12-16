import React from 'react';

/** Accessible alternative to a chart: the same rows, as a table. */
export default function ChartDataTable({ caption, columns, rows, onRowClick }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="text-left text-gray-500">{columns.map((c) => <th key={c} scope="col" className="p-1.5 font-medium">{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={`border-t border-gray-100 ${onRowClick ? 'hover:bg-gray-50' : ''}`}>
              {r.map((cell, j) => (j === 0 && onRowClick
                ? <th key={j} scope="row" className="p-1.5 text-left font-normal"><button type="button" className="text-primary hover:underline text-left" onClick={() => onRowClick(i)}>{cell}</button></th>
                : <td key={j} className="p-1.5">{cell}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
