import { HTMLAttributes, PointerEvent, ReactNode } from 'react';

interface SurfaceCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  interactive?: boolean;
  as?: 'div' | 'article' | 'section' | 'aside';
}

export function SurfaceCard({
  children,
  interactive = true,
  as = 'div',
  className = '',
  onPointerMove,
  ...rest
}: SurfaceCardProps) {
  const Tag = as;

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--cx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--cy', `${e.clientY - rect.top}px`);
    onPointerMove?.(e);
  };

  return (
    <Tag
      onPointerMove={handlePointerMove}
      className={[
        'fc-surface',
        interactive ? 'fc-surface-interactive' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </Tag>
  );
}
