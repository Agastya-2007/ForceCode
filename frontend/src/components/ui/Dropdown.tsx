import { ChevronDown, Check } from 'lucide-react';
import { KeyboardEvent, useEffect, useId, useRef, useState } from 'react';

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
}

interface DropdownProps<T extends string> {
  label: string;
  prefix?: string;
  value: T;
  options: DropdownOption<T>[];
  onChange: (value: T) => void;
  className?: string;
}

export function Dropdown<T extends string>({
  label,
  prefix,
  value,
  options,
  onChange,
  className = '',
}: DropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value),
    ),
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listId = useId();

  const selectedOption = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setHighlightedIdx(Math.max(0, options.findIndex((o) => o.value === value)));
      } else {
        setHighlightedIdx((idx) => (idx + 1) % options.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
      } else {
        setHighlightedIdx((idx) => (idx - 1 + options.length) % options.length);
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (open) {
        e.preventDefault();
        const opt = options[highlightedIdx];
        if (opt) {
          onChange(opt.value);
          setOpen(false);
        }
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-150 hover:border-[var(--fc-border-amber)]"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.03)',
          borderColor: open ? 'var(--fc-border-amber)' : 'var(--fc-border)',
          color: 'var(--fc-text-primary)',
        }}
      >
        {prefix && (
          <span style={{ color: 'var(--fc-text-muted)' }}>{prefix}</span>
        )}
        <span>{selectedOption?.label}</span>
        <ChevronDown
          size={12}
          className={`transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          style={{ color: 'var(--fc-text-muted)' }}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute right-0 z-50 mt-1.5 min-w-[165px] overflow-hidden rounded-[9px] border p-1 shadow-xl backdrop-blur-xl"
          style={{
            backgroundColor: 'var(--fc-bg-surface-solid)',
            borderColor: 'var(--fc-border-strong)',
            boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
          }}
        >
          {options.map((opt, idx) => {
            const selected = opt.value === value;
            const highlighted = idx === highlightedIdx;
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={selected}
                onMouseEnter={() => setHighlightedIdx(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className="flex cursor-pointer items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[12px] transition-colors"
                style={{
                  backgroundColor: selected
                    ? 'var(--fc-accent-soft)'
                    : highlighted
                      ? 'var(--fc-bg-hover)'
                      : 'transparent',
                  color: selected ? 'var(--fc-accent)' : 'var(--fc-text-primary)',
                }}
              >
                <span>{opt.label}</span>
                {selected && <Check size={12} aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
