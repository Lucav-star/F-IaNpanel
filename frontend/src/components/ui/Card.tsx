import React from 'react';
import { cn } from '../../lib/utils';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
}

export function Card({ hover = false, className, children, ...props }: CardProps) {
  return (
    <div
      className={cn('brutal-card rounded-xl p-5', hover && 'brutal-card-hover', className)}
      {...props}
    >
      {children}
    </div>
  );
}
