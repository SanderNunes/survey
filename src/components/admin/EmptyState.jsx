import React from 'react';

export default function EmptyState({ message, action, onAction }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-500">
      <p>{message}</p>
      {action && <button type="button" onClick={onAction} className="mt-2 text-primary hover:underline">{action}</button>}
    </div>
  );
}
