import { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'icon';
type ButtonSize = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  style,
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;

  const sizeClass =
    variant === 'icon'
      ? 'h-8 w-8 p-0 justify-center'
      : size === 'sm'
        ? 'px-2.5 py-1 text-[11px] gap-1.5'
        : 'px-3 py-1.5 text-[12px] gap-1.5';

  const variantStyles: Record<ButtonVariant, React.CSSProperties> = {
    primary: {
      background: 'linear-gradient(135deg, var(--fc-accent-light), var(--fc-accent) 45%, var(--fc-accent-deep))',
      color: '#0a0b0e',
      borderColor: 'rgba(255, 219, 159, 0.45)',
      boxShadow: '0 4px 16px rgba(255, 154, 54, 0.22)',
    },
    secondary: {
      background: 'linear-gradient(135deg, rgba(255,255,255,0.05), rgba(255,255,255,0.015))',
      color: 'var(--fc-text-primary)',
      borderColor: 'var(--fc-border-strong)',
    },
    ghost: {
      background: 'transparent',
      color: 'var(--fc-text-secondary)',
      borderColor: 'transparent',
    },
    icon: {
      background: 'rgba(255, 255, 255, 0.03)',
      color: 'var(--fc-text-secondary)',
      borderColor: 'var(--fc-border)',
    },
  };

  return (
    <button
      type="button"
      disabled={isDisabled}
      className={[
        'fc-focus inline-flex items-center rounded-[7px] border font-medium transition-all duration-150 select-none',
        isDisabled
          ? 'cursor-not-allowed opacity-55'
          : 'cursor-pointer hover:-translate-y-[0.5px] hover:border-[var(--fc-border-amber)] active:translate-y-0 active:scale-[0.98]',
        sizeClass,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ ...variantStyles[variant], ...style }}
      {...rest}
    >
      {loading && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
