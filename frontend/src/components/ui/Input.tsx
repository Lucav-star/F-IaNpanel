import React from 'react';
import { cn } from '../../lib/utils';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

export function Input({ label, className, ...props }: InputProps) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-bold uppercase tracking-wide text-tinta-800">{label}</label>}
      <input
        className={cn(
          'w-full px-3.5 py-2 rounded-lg bg-cream-50 border-2 border-tinta-900 text-sm text-tinta-900 placeholder:text-tinta-700/50 focus:outline-none focus:bg-[#FFF9E6] focus:shadow-brutal-sm transition-all',
          className
        )}
        {...props}
      />
    </div>
  );
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
}

export function Select({ label, className, children, ...props }: SelectProps) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-bold uppercase tracking-wide text-tinta-800">{label}</label>}
      <select
        className={cn(
          'w-full px-3.5 py-2 rounded-lg bg-cream-50 border-2 border-tinta-900 text-sm font-medium text-tinta-900 focus:outline-none focus:bg-[#FFF9E6] focus:shadow-brutal-sm transition-all',
          className
        )}
        {...props}
      >
        {children}
      </select>
    </div>
  );
}
