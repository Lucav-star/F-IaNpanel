import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'gold' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const variants = {
    gold: 'bg-kunyit text-tinta-900 border-2 border-tinta-900 shadow-brutal-sm brutal-press font-bold hover:bg-kunyit-bright',
    secondary: 'bg-cream-50 text-tinta-900 border-2 border-tinta-900 shadow-brutal-sm brutal-press font-semibold hover:bg-cream-200',
    ghost: 'bg-transparent text-tinta-800 border-2 border-transparent hover:border-tinta-900 hover:bg-cream-100 font-semibold',
    danger: 'bg-bata-soft text-bata border-2 border-tinta-900 shadow-brutal-sm brutal-press font-bold hover:bg-[#f7d5c6]',
  };

  const sizes = {
    sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
    md: 'px-4 py-2 text-sm rounded-lg gap-2',
    lg: 'px-5 py-2.5 text-sm rounded-lg gap-2',
  };

  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
      {children}
    </button>
  );
}
