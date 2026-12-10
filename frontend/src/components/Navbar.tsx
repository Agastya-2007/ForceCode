import { NavLink } from 'react-router-dom';
import {
  Code2,
  LayoutDashboard,
  ListChecks,
  Menu,
  Moon,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { ForceCodeLogo } from './ForceCodeLogo';
import { ThemeMode } from '../types';
import { SAMPLE_USER } from '../data/mockData';

interface NavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const NAV_ITEMS = [
  { to: '/', label: 'Problems', icon: ListChecks, end: true },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/study-plans', label: 'Study Plans', icon: Code2 },
  { to: '/workspace/1850E', label: 'Workspace', icon: Terminal },
];

export function Navbar({ theme, onToggleTheme }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-sm transition-colors duration-150"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--fc-bg-surface) 92%, transparent)',
        borderColor: 'var(--fc-border)',
      }}
    >
      <div className="mx-auto flex h-12 max-w-[1440px] items-center justify-between px-4">
        {/* Left: Brand + Primary Nav */}
        <div className="flex items-center gap-6">
          <NavLink
            to="/"
            className="flex items-center gap-2 font-semibold tracking-tight"
            style={{ color: 'var(--fc-text-primary)' }}
          >
            <ForceCodeLogo />
            <span className="text-[15px] font-bold tracking-tight">
              Force<span style={{ color: 'var(--fc-accent)' }}>Code</span>
            </span>
          </NavLink>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  [
                    'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors duration-150',
                    isActive ? 'font-semibold' : 'hover:opacity-90',
                  ].join(' ')
                }
                style={({ isActive }) => ({
                  backgroundColor: isActive ? 'var(--fc-bg-elevated)' : 'transparent',
                  color: isActive ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
                })}
              >
                <Icon
                  size={14}
                  style={{ color: 'inherit' }}
                  aria-hidden="true"
                />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {/* Right: Phase badge, Handle preview, Theme toggle */}
        <div className="flex items-center gap-2">
          <span
            className="hidden items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium sm:inline-flex"
            style={{
              backgroundColor: 'var(--fc-accent-soft)',
              borderColor: 'var(--fc-accent-border)',
              color: 'var(--fc-accent)',
            }}
            title="Phase 1 UI foundation uses clearly labelled sample data"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: 'var(--fc-accent)' }}
            />
            Sample Data · Phase 1
          </span>

          <NavLink
            to="/dashboard"
            className="hidden items-center gap-2 rounded-md border px-2.5 py-1 text-[12px] font-medium transition-colors duration-150 sm:inline-flex"
            style={{
              backgroundColor: 'var(--fc-bg-elevated)',
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-primary)',
            }}
            title="Demo handle preview (Codeforces OIDC login added in Phase 8)"
          >
            <span
              className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold"
              style={{
                backgroundColor: 'var(--fc-accent)',
                color: 'var(--fc-accent-fg)',
              }}
            >
              D
            </span>
            <span className="font-mono text-[12px]">{SAMPLE_USER.handle}</span>
            <span
              className="font-mono text-[11px]"
              style={{ color: 'var(--fc-accent)' }}
            >
              {SAMPLE_USER.rating}
            </span>
          </NavLink>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-8 w-8 items-center justify-center rounded-md border transition-colors duration-150 hover:opacity-90"
            style={{
              backgroundColor: 'var(--fc-bg-elevated)',
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-secondary)',
            }}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            className="flex h-8 w-8 items-center justify-center rounded-md border md:hidden"
            style={{
              backgroundColor: 'var(--fc-bg-elevated)',
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-secondary)',
            }}
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t px-4 py-2 md:hidden"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-[13px] font-medium"
                style={({ isActive }) => ({
                  backgroundColor: isActive ? 'var(--fc-bg-elevated)' : 'transparent',
                  color: isActive ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
                })}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
