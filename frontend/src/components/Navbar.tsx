import { Menu, Moon, Sun, UserPlus, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useActiveHandle } from '../hooks/useActiveHandle';
import { ThemeMode } from '../types';
import { ForceCodeLogo } from './ForceCodeLogo';
import { Button } from './ui/Button';

interface NavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  compact?: boolean;
}

const NAV_ITEMS = [
  { to: '/', label: 'Problems', match: (p: string) => p === '/' },
  { to: '/dashboard', label: 'Dashboard', match: (p: string) => p.startsWith('/dashboard') },
  { to: '/study-plans', label: 'Study Plans', match: (p: string) => p.startsWith('/study-plans') },
  { to: '/bookmarks', label: 'Bookmarks', match: (p: string) => p.startsWith('/bookmarks') },
  { to: '/revision', label: 'Revision', match: (p: string) => p.startsWith('/revision') },
  { to: '/workspace/1850E', label: 'Workspace', match: (p: string) => p.startsWith('/workspace') },
];

export function Navbar({ theme, onToggleTheme, compact = false }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pathname } = useLocation();
  const { activeHandle, profile } = useActiveHandle();
  const navRef = useRef<HTMLElement | null>(null);
  const linkRefs = useRef<(HTMLAnchorElement | null)[]>([]);
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((item) => item.match(pathname)),
  );

  const updateIndicator = () => {
    const activeEl = linkRefs.current[activeIdx];
    const navEl = navRef.current;
    if (!activeEl || !navEl) return;
    setIndicator({
      left: activeEl.offsetLeft,
      width: activeEl.offsetWidth,
      ready: true,
    });
  };

  useLayoutEffect(() => {
    updateIndicator();
  }, [activeIdx, pathname]);

  useEffect(() => {
    window.addEventListener('resize', updateIndicator);
    return () => window.removeEventListener('resize', updateIndicator);
  }, [activeIdx]);

  return (
    <div
      className={
        compact
          ? 'relative z-40 px-3 pt-2.5 pb-1.5'
          : 'relative z-40 mx-auto w-full max-w-[1330px] px-4 pt-5 sm:px-6 lg:px-[42px]'
      }
    >
      <header
        className="flex items-center justify-between gap-4 rounded-[14px] border px-4 py-3 backdrop-blur-[18px] transition-colors duration-200 sm:px-[22px]"
        style={{
          background: 'var(--fc-nav-gradient)',
          borderColor: 'var(--fc-border)',
          boxShadow: 'var(--fc-shadow-nav)',
        }}
      >
        {/* Left: Exact ForceCode Brand */}
        <NavLink to="/" className="fc-focus rounded-md">
          <ForceCodeLogo size={compact ? 28 : 33} />
        </NavLink>

        {/* Center: Floating Nav with Smooth Amber Indicator */}
        <nav
          ref={navRef}
          aria-label="Primary navigation"
          className="relative hidden items-center gap-6 md:flex lg:gap-7"
        >
          {NAV_ITEMS.map(({ to, label, match }, idx) => {
            const active = match(pathname);
            return (
              <NavLink
                key={to}
                ref={(el) => {
                  linkRefs.current[idx] = el;
                }}
                to={to}
                className="fc-focus relative py-1 text-[13px] font-medium transition-colors duration-150"
                style={{
                  color: active ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
                }}
              >
                {label}
              </NavLink>
            );
          })}

          {indicator.ready && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-[15px] h-[2px] rounded-full transition-all duration-200 ease-out"
              style={{
                left: 0,
                width: `${indicator.width}px`,
                transform: `translateX(${indicator.left}px)`,
                backgroundColor: 'var(--fc-accent)',
                boxShadow: '0 0 10px var(--fc-accent)',
              }}
            />
          )}
        </nav>

        {/* Right: Active Handle Status, Profile Chip, Theme Toggle */}
        <div className="flex items-center gap-2.5">
          {activeHandle ? (
            <>
              <span
                className="hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] tracking-wide lg:inline-flex"
                style={{
                  backgroundColor: 'var(--fc-accent-soft)',
                  borderColor: 'var(--fc-accent-border)',
                  color: 'var(--fc-accent-light)',
                }}
                title="Public Codeforces handle lookup (unverified). Official OIDC sign-in arrives in Phase 8."
              >
                <span
                  className="fc-dot-pulse h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--fc-accent)' }}
                />
                PUBLIC LOOKUP
              </span>

              <NavLink
                to="/dashboard"
                className="fc-focus flex items-center gap-2.5 rounded-full border py-1 pr-3 pl-1.5 text-[12px] transition-colors duration-150 hover:border-[var(--fc-border-amber)]"
                style={{
                  backgroundColor: 'rgba(255, 255, 255, 0.025)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
                title="View synced Codeforces dashboard"
              >
                <span
                  className="grid h-7 w-7 place-items-center rounded-full border text-[12px] font-bold uppercase"
                  style={{
                    backgroundColor: 'var(--fc-accent-soft)',
                    borderColor: 'var(--fc-accent-border)',
                    color: 'var(--fc-accent)',
                  }}
                >
                  {activeHandle[0]}
                </span>
                <span className="hidden sm:inline font-medium">{profile?.handle ?? activeHandle}</span>
                {profile?.rating !== null && profile?.rating !== undefined ? (
                  <span className="font-mono text-[12px] font-semibold" style={{ color: 'var(--fc-accent)' }}>
                    {profile.rating}
                  </span>
                ) : (
                  <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                    Unrated
                  </span>
                )}
              </NavLink>
            </>
          ) : (
            <NavLink
              to="/dashboard"
              className="fc-focus flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors duration-150 hover:border-[var(--fc-border-amber)]"
              style={{
                backgroundColor: 'var(--fc-accent-soft)',
                borderColor: 'var(--fc-accent-border)',
                color: 'var(--fc-accent-light)',
              }}
            >
              <UserPlus size={13} aria-hidden="true" />
              <span>Connect Handle</span>
            </NavLink>
          )}

          <Button
            variant="icon"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </Button>

          <Button
            variant="icon"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="md:hidden"
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          </Button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="mt-2 rounded-[12px] border p-2 backdrop-blur-xl md:hidden"
          style={{
            backgroundColor: 'var(--fc-bg-surface-solid)',
            borderColor: 'var(--fc-border-strong)',
            boxShadow: 'var(--fc-shadow-nav)',
          }}
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, match }) => {
              const active = match(pathname);
              return (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between rounded-[8px] px-3 py-2 text-[13px] font-medium transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--fc-accent-soft)' : 'transparent',
                    color: active ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
                  }}
                >
                  <span>{label}</span>
                  {active && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--fc-accent)' }}
                    />
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
