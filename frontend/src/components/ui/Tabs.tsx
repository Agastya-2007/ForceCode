export interface TabItem<T extends string> {
  id: T;
  label: string;
}

interface TabsProps<T extends string> {
  items: TabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
}

export function Tabs<T extends string>({
  items,
  activeId,
  onChange,
  ariaLabel,
}: TabsProps<T>) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="flex items-center gap-1">
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className="fc-focus relative cursor-pointer rounded-[6px] px-2.5 py-1 text-[12px] font-medium transition-colors duration-150"
            style={{
              backgroundColor: active ? 'var(--fc-accent-soft)' : 'transparent',
              color: active ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
            }}
          >
            <span>{item.label}</span>
            {active && (
              <span
                aria-hidden="true"
                className="absolute right-2 -bottom-[5px] left-2 h-[2px] rounded-full"
                style={{
                  backgroundColor: 'var(--fc-accent)',
                  boxShadow: '0 0 8px var(--fc-accent)',
                }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
