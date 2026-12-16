import React from 'react';

export default function ChartEmptyState({ message }) {
  return <div className="flex items-center justify-center min-h-[8rem] rounded-lg bg-gray-50 text-sm text-gray-500 p-4 text-center">{message}</div>;
}
