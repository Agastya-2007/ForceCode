import {
  ChevronDown,
  Database,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  UserPlus,
  X,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useActiveHandle } from '../hooks/useActiveHandle';
import { useOptionalAuth } from '../hooks/useAuth';
import { ThemeMode } from '../types';
import { ForceCodeLogo } from './ForceCodeLogo';
import { Button } from './ui/Button';

interface NavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  compact?: boolean;
  onOpenCommandPalette?: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Problems', match: (p: string) => p === '/' },
  { to: '/dashboard', label: 'Dashboard', match: (p: string) => p.startsWith('/dashboard') },
  { to: '/skills', label: 'Skill Tree', match: (p: string) => p.startsWith('/skills') },
  { to: '/study-plans', label: 'Study Plans', match: (p: string) => p.startsWith('/study-plans') },
  { to: '/bookmarks', label: 'Bookmarks', match: (p: string) => p.startsWith('/bookmarks') },
  { to: '/revision', label: 'Revision', match: (p: string) => p.startsWith('/revision') },
  { to: '/workspace/1850E', label: 'Workspace', match: (p: string) => p.startsWith('/workspace') },
];

export function Navbar({ theme, onToggleTheme, compact = false, onOpenCommandPalette }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { activeHandle, profile } = useActiveHandle();
  const {
    authenticated,
    session,
    oidcConfigured,
    hasPendingMigration,
    openMigrationModal,
    logout,
  } = useOptionalAuth();
  const navRef = useRef<HTMLElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  const verifiedAccount = authenticated ? session?.account : null;
  const loginReturnTarget = `${pathname}${search}` || '/dashboard';
  const loginHref = `/api/auth/codeforces/login?next=${encodeURIComponent(
    pathname.startsWith('/workspace') || pathname === '/dashboard' ? loginReturnTarget : '/dashboard',
  )}`;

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

        {/* Right: Command Palette / Verified OIDC Session / Public Handle Lookup / Theme Toggle */}
        <div className="flex items-center gap-2">
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open command palette"
              title="Search everything (Cmd+K / Ctrl+K)"
              className="fc-focus hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors duration-150 hover:border-[var(--fc-border-amber)] lg:inline-flex"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.025)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-secondary)',
              }}
            >
              <Search size={12} aria-hidden="true" />
              <kbd className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                ⌘K
              </kbd>
            </button>
          )}
          {verifiedAccount ? (
            <div ref={accountMenuRef} className="relative flex items-center gap-2">
              {activeHandle &&
                activeHandle.toLowerCase() !== verifiedAccount.handle.toLowerCase() && (
                  <NavLink
                    to="/dashboard"
                    className="hidden items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] lg:inline-flex"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.025)',
                      borderColor: 'var(--fc-border)',
                      color: 'var(--fc-text-muted)',
                    }}
                    title={`Viewing unverified public handle ${activeHandle}`}
                  >
                    LOOKING UP: {activeHandle}
                  </NavLink>
                )}

              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                aria-label="Verified Codeforces account menu"
                className="fc-focus flex items-center gap-2 rounded-full border py-1 pr-2.5 pl-1.5 text-[12px] transition-colors duration-150 hover:border-[var(--fc-border-amber)]"
                style={{
                  backgroundColor: 'rgba(62, 207, 142, 0.08)',
                  borderColor: 'rgba(62, 207, 142, 0.3)',
                  color: 'var(--fc-text-primary)',
                }}
              >
                {verifiedAccount.avatar ? (
                  <img
                    src={verifiedAccount.avatar}
                    alt={`${verifiedAccount.handle} avatar`}
                    className="h-7 w-7 rounded-full border object-cover"
                    style={{ borderColor: 'rgba(62, 207, 142, 0.4)' }}
                  />
                ) : (
                  <span
                    className="grid h-7 w-7 place-items-center rounded-full border text-[12px] font-bold uppercase"
                    style={{
                      backgroundColor: 'rgba(62, 207, 142, 0.14)',
                      borderColor: 'rgba(62, 207, 142, 0.4)',
                      color: '#3ecf8e',
                    }}
                  >
                    {verifiedAccount.handle[0]}
                  </span>
                )}
                <span className="hidden font-medium sm:inline">{verifiedAccount.handle}</span>
                <span
                  className="hidden items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase lg:inline-flex"
                  style={{
                    backgroundColor: 'rgba(62, 207, 142, 0.12)',
                    borderColor: 'rgba(62, 207, 142, 0.32)',
                    color: '#3ecf8e',
                  }}
                >
                  <ShieldCheck size={10} />
                  Verified
                </span>
                {verifiedAccount.rating !== null && verifiedAccount.rating !== undefined && (
                  <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--fc-accent)' }}>
                    {verifiedAccount.rating}
                  </span>
                )}
                <ChevronDown size={13} style={{ color: 'var(--fc-text-muted)' }} />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account actions"
                  className="absolute top-[calc(100%+8px)] right-0 z-50 w-64 rounded-[14px] border p-2 backdrop-blur-xl"
                  style={{
                    backgroundColor: 'var(--fc-bg-surface-solid)',
                    borderColor: 'var(--fc-border-strong)',
                    boxShadow: 'var(--fc-shadow-nav)',
                  }}
                >
                  <div
                    className="mb-1.5 rounded-[10px] border px-3 py-2"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.025)',
                      borderColor: 'var(--fc-border)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                        {verifiedAccount.handle}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 font-mono text-[10px]"
                        style={{ color: '#3ecf8e' }}
                      >
                        <ShieldCheck size={11} /> OIDC
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      <span className="capitalize">{verifiedAccount.rank ?? 'Unranked'}</span>
                      <span>Rating: {verifiedAccount.rating ?? 'Unrated'}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate('/dashboard');
                    }}
                    className="flex w-full items-center justify-between rounded-[8px] px-3 py-2 text-left text-[12px] transition hover:bg-white/5"
                    style={{ color: 'var(--fc-text-primary)' }}
                  >
                    <span>Performance Dashboard</span>
                  </button>

                  {hasPendingMigration && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        openMigrationModal();
                      }}
                      className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[12px] transition hover:bg-white/5"
                      style={{ color: 'var(--fc-accent-light)' }}
                    >
                      <Database size={13} />
                      <span>Migrate Local Data</span>
                    </button>
                  )}

                  <div
                    className="my-1 border-t px-3 pt-1.5 pb-1 font-mono text-[10px]"
                    style={{
                      borderColor: 'var(--fc-border)',
                      color: 'var(--fc-text-muted)',
                    }}
                  >
                    Official Submissions: Phase 9
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      setAccountMenuOpen(false);
                      await logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-[8px] px-3 py-2 text-left text-[12px] transition hover:bg-white/5"
                    style={{ color: '#ff8e8e' }}
                  >
                    <LogOut size={13} />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {activeHandle ? (
                <NavLink
                  to="/dashboard"
                  className="fc-focus flex items-center gap-2 rounded-full border py-1 pr-2.5 pl-1.5 text-[12px] transition-colors duration-150 hover:border-[var(--fc-border-amber)]"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-primary)',
                  }}
                  title="Unverified public Codeforces handle lookup"
                >
                  <span
                    className="grid h-6 w-6 place-items-center rounded-full border text-[11px] font-bold uppercase"
                    style={{
                      backgroundColor: 'var(--fc-accent-soft)',
                      borderColor: 'var(--fc-accent-border)',
                      color: 'var(--fc-accent)',
                    }}
                  >
                    {activeHandle[0]}
                  </span>
                  <span className="hidden font-medium sm:inline">
                    {profile?.handle ?? activeHandle}
                  </span>
                  <span
                    className="hidden rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase lg:inline"
                    style={{
                      borderColor: 'var(--fc-border)',
                      color: 'var(--fc-text-muted)',
                    }}
                  >
                    Public
                  </span>
                </NavLink>
              ) : (
                <NavLink
                  to="/dashboard"
                  className="fc-focus hidden items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[12px] font-medium transition-colors duration-150 hover:border-[var(--fc-border-amber)] sm:flex"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.025)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-secondary)',
                  }}
                >
                  <UserPlus size={13} aria-hidden="true" />
                  <span>Lookup Handle</span>
                </NavLink>
              )}

              <a
                href={loginHref}
                className="fc-focus inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all duration-150 hover:brightness-110"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(255, 154, 54, 0.2), rgba(244, 121, 25, 0.12))',
                  borderColor: 'var(--fc-accent-border)',
                  color: 'var(--fc-accent-light)',
                }}
                title={
                  oidcConfigured
                    ? 'Authenticate via Official Codeforces OpenID Connect'
                    : 'Sign in with Codeforces (OIDC)'
                }
              >
                <LogIn size={13} aria-hidden="true" />
                <span className="hidden sm:inline">Sign in with Codeforces</span>
                <span className="sm:hidden">Sign in</span>
              </a>
            </>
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
