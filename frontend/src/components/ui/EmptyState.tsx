import React from 'react';
import { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="brutal-card rounded-xl p-10 flex flex-col items-center justify-center text-center bg-cream-100">
      <div className="w-12 h-12 rounded-xl bg-kunyit border-2 border-tinta-900 shadow-brutal-sm flex items-center justify-center mb-4">
        <Icon className="w-5 h-5 text-tinta-900" />
      </div>
      <h3 className="font-display font-bold text-base text-tinta-900">{title}</h3>
      <p className="text-sm text-tinta-700 mt-1 max-w-sm">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
