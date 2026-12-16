import React from 'react';
import StackedBarChart from './StackedBarChart';

/** Side-by-side bars per category (same engine as the stacked chart, no stacking). */
export default function GroupedBarChart({ rows, series, onSegment }) {
  return <StackedBarChart rows={rows} series={series} onSegment={onSegment} grouped />;
}
