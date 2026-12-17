import { NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  FolderKanban,
  Bot,
  Globe,
  FolderOpen,
  Terminal,
  Activity,
  Settings,
  Egg,
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { JawaCrestLogo } from '../ui/JawaSvgs';

const navItems = [
  { to: '/', label: 'Overview', aksara: 'ꦫꦶꦁꦏꦼꦱꦤ꧀', icon: LayoutDashboard },
  { to: '/projects', label: 'My Projects', aksara: 'ꦥꦿꦺꦴꦪꦺꦏ꧀', icon: FolderKanban },
  { to: '/bots', label: 'Telegram Bots', aksara: 'ꦧꦺꦴꦠ꧀', icon: Bot },
  { to: '/apis', label: 'API Hosting', aksara: 'ꦄꦥ꦳ꦶ', icon: Globe },
  { to: '/eggs', label: 'Runtime Eggs', aksara: 'ꦌꦒ꧀', icon: Egg },
  { to: '/files', label: 'File Manager', aksara: 'ꦧꦼꦂꦏꦱ꧀', icon: FolderOpen },
  { to: '/console', label: 'Console', aksara: 'ꦏꦺꦴꦤ꧀ꦱꦺꦴꦭ꧀', icon: Terminal },
  { to: '/monitoring', label: 'Monitoring', aksara: 'ꦥꦤ꧀ꦠꦺꦴꦮꦤ꧀', icon: Activity },
  { to: '/settings', label: 'Settings', aksara: 'ꦥꦼꦔꦠꦸꦫꦤ꧀', icon: Settings },
];

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  const { user, logout } = useAuth();

  const renderContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-cream-100 border-r-[3px] border-tinta-900">
      <div className="batik-stripe w-full shrink-0" />

      {/* Brand */}
      <div className="h-20 px-4 flex items-center justify-between border-b-2 border-tinta-900 bg-cream-50 shrink-0">
        <div className={cn('flex items-center gap-3 overflow-hidden', collapsed && !isMobile && 'justify-center w-full')}>
          <JawaCrestLogo className="w-10 h-10 shrink-0" />
          {(!collapsed || isMobile) && (
            <div className="leading-tight min-w-0">
              <p className="font-display font-bold text-base tracking-tight text-tinta-900 truncate">F-IaNpanel</p>
              <p className="font-aksara text-[11px] text-sogan font-semibold truncate">ꦥꦤꦼꦭ꧀ ꦗꦮ</p>
            </div>
          )}
        </div>
        {isMobile ? (
          <button
            onClick={onCloseMobile}
            className="p-1.5 rounded-lg border-2 border-tinta-900 bg-cream-50 text-tinta-900"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={onToggleCollapse}
            className="hidden lg:flex p-1.5 rounded-lg border-2 border-tinta-900 bg-cream-50 text-tinta-900 hover:bg-kunyit transition-colors shadow-brutal-sm"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => isMobile && onCloseMobile()}
              className={({ isActive }) =>
                cn(
                  'relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-bold transition-all duration-150 border-2',
                  collapsed && !isMobile && 'justify-center px-0',
                  isActive
                    ? 'bg-kunyit text-tinta-900 border-tinta-900 shadow-brutal-sm'
                    : 'bg-transparent text-tinta-800 border-transparent hover:bg-cream-50 hover:border-tinta-900'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={cn('w-[18px] h-[18px] shrink-0', isActive ? 'text-tinta-900' : 'text-sogan')} />
                  {(!collapsed || isMobile) && (
                    <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                      <span className="truncate">{item.label}</span>
                      <span className={cn('font-aksara text-[10px] hidden xl:inline', isActive ? 'text-tinta-900/70' : 'text-sogan/60')}>
                        {item.aksara}
                      </span>
                    </div>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Footer User */}
      <div className="p-3 border-t-2 border-tinta-900 bg-cream-50 shrink-0">
        {(!collapsed || isMobile) ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-cream-200 border-2 border-tinta-900">
            <div className="min-w-0">
              <p className="text-xs font-bold text-tinta-900 truncate">{user?.displayName || user?.username}</p>
              <p className="text-[10px] uppercase font-bold tracking-wider text-sogan">{user?.role}</p>
            </div>
            <button
              onClick={() => void logout()}
              className="p-1.5 rounded-lg border-2 border-tinta-900 bg-bata-soft text-bata hover:bg-[#f7d5c6] transition-colors"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => void logout()}
            className="w-full flex items-center justify-center p-2.5 rounded-lg border-2 border-tinta-900 bg-bata-soft text-bata"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-all duration-200 h-screen sticky top-0',
          collapsed ? 'w-[76px]' : 'w-[264px]'
        )}
      >
        {renderContent(false)}
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onCloseMobile}
              className="fixed inset-0 bg-tinta-900/60"
            />
            <motion.aside
              initial={{ x: -270 }}
              animate={{ x: 0 }}
              exit={{ x: -270 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              className="relative w-[270px] max-w-[85vw] h-full z-10"
            >
              {renderContent(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
