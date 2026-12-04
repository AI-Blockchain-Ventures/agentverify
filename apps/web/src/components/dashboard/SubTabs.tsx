'use client'

/** A row of tabs inside one dashboard page (e.g. Agent Guard: Activity · Approvals · Company rules · Set up). */
export function SubTabs<T extends string>({ items, active, onChange, label }: { items: { id: T; label: string; badge?: number }[]; active: T; onChange: (id: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1 pb-1">
      {items.map(it => {
        const on = it.id === active
        return (
          <button
            key={it.id}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(it.id)}
            style={{
              backgroundColor: on ? 'rgba(124,58,237,0.12)' : 'transparent',
              border: `1px solid ${on ? '#7C3AED' : 'var(--border)'}`,
              color: on ? 'var(--accent-purple-text)' : 'var(--text-secondary)',
            }}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors hover:opacity-85"
          >
            {it.label}
            {it.badge ? <span className="rounded-full bg-[#7C3AED] px-1.5 text-[10px] font-bold text-white">{it.badge > 9 ? '9+' : it.badge}</span> : null}
          </button>
        )
      })}
    </div>
  )
}
