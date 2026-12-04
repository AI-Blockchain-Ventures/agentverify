'use client'

import Link from 'next/link'
import type { DashboardTab } from '@/types'
import { useAuth } from '@/components/auth/AuthProvider'
import { Brand } from '@/components/layout/Brand'
import { NavIcon } from '@/components/layout/NavIcon'
import { APP_VERSION_SHORT } from '@/lib/release'
import { NAV_FOOTER, NAV_SECTIONS, menuItemFor, type NavItem } from '@/lib/dashboardNav'

const itemClass = 'av-transition flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium'
const itemStyle = (active: boolean) => ({
  backgroundColor: active ? 'rgba(124,58,237,0.10)' : 'transparent',
  color: active ? 'var(--accent-purple-text)' : 'var(--text-secondary)',
  fontWeight: active ? 600 : 500,
})

export function Sidebar({
  active,
  onChange,
  reportBadge,
  planLabel,
  isAdmin = false,
}: {
  active: DashboardTab
  onChange: (tab: DashboardTab) => void
  reportBadge?: number
  planLabel: string
  isAdmin?: boolean
}) {
  const { user, signOut } = useAuth()
  const selected = menuItemFor(active)

  const item = (it: NavItem) => {
    const isActive = selected === it.id
    return (
      <button key={it.id} onClick={() => onChange(it.id)} aria-current={isActive ? 'page' : undefined} style={itemStyle(isActive)} className={`${itemClass} hover:bg-[var(--surface)]`}>
        <NavIcon id={it.id} />
        <span className="min-w-0 text-left leading-tight">
          {it.label}
          {it.hint && <span style={{ color: 'var(--text-muted)' }} className="block truncate text-[10.5px] font-normal">{it.hint}</span>}
        </span>
        {it.id === 'scan' && reportBadge && reportBadge > 0 ? (
          <span className="ml-auto rounded-full bg-[#D92D20] px-1.5 py-0.5 text-[11px] font-bold text-white" aria-label={`${reportBadge} new reports`}>
            {reportBadge > 9 ? '9+' : reportBadge}
          </span>
        ) : null}
      </button>
    )
  }

  return (
    <aside
      style={{ backgroundColor: 'var(--sidebar-bg)', borderRight: '1px solid var(--border)' }}
      className="fixed left-0 top-0 flex h-screen w-60 flex-col 2xl:w-64"
    >
      <div className="px-4 pb-3 pt-4">
        <button onClick={() => onChange('overview')} aria-label="Dashboard home" className="block text-[15px] transition-opacity hover:opacity-80">
          <Brand size={30} />
        </button>
        <div style={{ border: '1px solid var(--border)' }} className="mt-4 flex items-center gap-2.5 rounded-lg px-2.5 py-2">
          <span style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border-light)', color: 'var(--text-secondary)' }} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-bold">
            {(user?.email?.[0] ?? 'U').toUpperCase()}
          </span>
          <div className="min-w-0 leading-tight">
            <p style={{ color: 'var(--text-primary)' }} className="truncate text-xs font-semibold">{user?.email ?? 'Your workspace'}</p>
            <p style={{ color: 'var(--text-muted)' }} className="text-[11px]">{planLabel} plan</p>
          </div>
        </div>
      </div>

      <nav aria-label="Dashboard" className="flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
        {NAV_SECTIONS.map(section => (
          <div key={section.label || 'main'}>
            {section.label && <p style={{ color: 'var(--text-muted)' }} className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider">{section.label}</p>}
            <div className="space-y-0.5">{section.items.map(item)}</div>
          </div>
        ))}
      </nav>

      <div style={{ borderTop: '1px solid var(--border)' }} className="space-y-0.5 px-2.5 py-3">
        {NAV_FOOTER.map(item)}
        {isAdmin && (
          <Link href="/admin" style={itemStyle(false)} className={`${itemClass} hover:bg-[var(--surface)]`}>
            <NavIcon id="admin" />
            <span>Admin</span>
          </Link>
        )}
        <Link href="/docs" target="_blank" style={itemStyle(false)} className={`${itemClass} hover:bg-[var(--surface)]`}>
          <NavIcon id="docs" />
          <span>Help &amp; docs</span>
        </Link>
      </div>

      <div style={{ borderTop: '1px solid var(--border)', color: 'var(--text-muted)' }} className="flex items-center justify-between px-4 py-3 text-xs">
        <span>{APP_VERSION_SHORT}</span>
        <button onClick={signOut} className="cursor-pointer transition-colors hover:text-[color:var(--accent-red-text)]">Sign out</button>
      </div>
    </aside>
  )
}
