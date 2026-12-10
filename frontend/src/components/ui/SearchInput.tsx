import { Search } from 'lucide-react';
import { InputHTMLAttributes, useEffect, useRef } from 'react';

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  shortcutHint?: string;
  enableGlobalShortcut?: boolean;
}

export function SearchInput({
  shortcutHint = '⌘ K',
  enableGlobalShortcut = false,
  className = '',
  ...rest
}: SearchInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!enableGlobalShortcut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enableGlobalShortcut]);

  return (
    <div
      className={`flex items-center gap-2 rounded-[7px] border px-3 py-1.5 transition-colors duration-150 focus-within:border-[var(--fc-border-amber)] ${className}`}
      style={{
        backgroundColor: 'rgba(255, 255, 255, 0.03)',
        borderColor: 'var(--fc-border)',
      }}
    >
      <Search size={13} style={{ color: 'var(--fc-text-muted)' }} className="shrink-0" aria-hidden="true" />
      <input
        ref={inputRef}
        type="search"
        className="w-full bg-transparent text-[12px] outline-none placeholder:text-[var(--fc-text-muted)]"
        style={{ color: 'var(--fc-text-primary)' }}
        {...rest}
      />
      {shortcutHint && (
        <kbd
          className="hidden shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] sm:inline-block"
          style={{
            borderColor: 'var(--fc-border-strong)',
            color: 'var(--fc-text-muted)',
          }}
        >
          {shortcutHint}
        </kbd>
      )}
    </div>
  );
}
