import { cn } from '../../lib/utils';
import type { ProjectStatus } from '../../types';

const statusStyles: Record<string, string> = {
  running: 'bg-pandan-soft text-pandan border-tinta-900',
  healthy: 'bg-pandan-soft text-pandan border-tinta-900',
  stopped: 'bg-cream-300 text-tinta-700 border-tinta-900',
  starting: 'bg-[#FEF3C7] text-sogan border-tinta-900',
  stopping: 'bg-[#FEF3C7] text-sogan border-tinta-900',
  crashed: 'bg-bata-soft text-bata border-tinta-900',
  error: 'bg-bata-soft text-bata border-tinta-900',
  unhealthy: 'bg-bata-soft text-bata border-tinta-900',
  unknown: 'bg-cream-200 text-tinta-700 border-tinta-900',
};

export function StatusBadge({ status }: { status: ProjectStatus | 'healthy' | 'unhealthy' | 'unknown' | string }) {
  const dotColor =
    status === 'running' || status === 'healthy'
      ? 'bg-pandan animate-pulse'
      : status === 'starting' || status === 'stopping'
        ? 'bg-kunyit-dark animate-pulse'
        : status === 'crashed' || status === 'error' || status === 'unhealthy'
          ? 'bg-bata'
          : 'bg-tinta-700';

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border-2 uppercase tracking-wide',
        statusStyles[status] || statusStyles.unknown
      )}
    >
      <span className={cn('w-2 h-2 rounded-full border border-tinta-900', dotColor)} />
      {status}
    </span>
  );
}
