import { Menu, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface TopbarProps {
  title: string;
  onOpenMobile: () => void;
}

export function Topbar({ title, onOpenMobile }: TopbarProps) {
  const { user } = useAuth();

  return (
    <header className="h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between border-b-[3px] border-tinta-900 bg-cream-50 sticky top-0 z-30">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobile}
          className="lg:hidden p-2 rounded-lg border-2 border-tinta-900 bg-cream-200 text-tinta-900 shadow-brutal-sm"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h1 className="font-display font-bold text-lg text-tinta-900 truncate">{title}</h1>
          <span className="hidden md:inline font-aksara text-xs text-sogan font-semibold shrink-0">
            ꦱꦸꦒꦼꦁ ꦫꦮꦸꦃ
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-lg bg-cream-200 border-2 border-tinta-900 shadow-brutal-sm">
          <ShieldCheck className="w-3.5 h-3.5 text-pandan" />
          <span className="text-[11px] font-bold text-tinta-900 uppercase tracking-wide">{user?.role}</span>
        </div>
      </div>
    </header>
  );
}
