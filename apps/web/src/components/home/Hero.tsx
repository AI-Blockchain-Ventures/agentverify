'use client'

import Link from 'next/link'
import { useState } from 'react'
import { APP_VERSION_SHORT } from '@/lib/release'
import { GuardDemo } from '@/components/home/GuardDemo'

interface HeroProps {
  openAuth: (mode: 'signIn' | 'signUp') => void
}

const START_COMMAND = 'npx agentverify'

/** The one command, with a copy button. */
function StartCommand() {
  const [copied, setCopied] = useState(false)
  return (
    <div style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)' }} className="flex max-w-md items-center gap-3 rounded-lg py-2 pl-4 pr-2">
      <span aria-hidden="true" style={{ color: 'var(--text-muted)' }} className="font-mono text-sm">$</span>
      <code style={{ color: 'var(--text-primary)' }} className="flex-1 font-mono text-base font-semibold">{START_COMMAND}</code>
      <button
        type="button"
        onClick={() => { void navigator.clipboard?.writeText(START_COMMAND).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500) }) }}
        className="rounded-md bg-[#7C3AED] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#6D28D9]"
        aria-label="Copy the command npx agentverify"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}

export function Hero({ openAuth }: HeroProps) {
  return (
    <section style={{ borderBottom: '1px solid var(--border)' }}>
      <div className="av-container grid items-center gap-10 py-14 md:py-20 lg:grid-cols-[1.05fr_1fr] lg:gap-14 2xl:gap-20 2xl:py-24">
        <div>
          <Link
            href="/whats-new"
            style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}
            className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium"
          >
            <span className="font-semibold text-[color:var(--accent-purple-text)]">New</span> Agent Verify {APP_VERSION_SHORT.slice(1)} · Claude Code plugin, Codex and attack tests →
          </Link>

          <h1 style={{ color: 'var(--text-primary)' }} className="mt-5 text-4xl font-bold leading-[1.08] tracking-tight sm:text-5xl xl:text-[56px] 2xl:text-[60px]">
            Your AI coding agent can be tricked into leaking your keys.
          </h1>

          <p style={{ color: 'var(--text-secondary)' }} className="mt-5 max-w-xl text-base leading-relaxed md:text-lg 2xl:max-w-2xl 2xl:text-xl">
            One hidden line in a README or web page is enough. Agent Verify checks every command <strong>Claude Code, Cursor and Codex</strong> run before it happens, blocks key leaks, wiped folders and hidden instructions, and lets you test whether your agents can be tricked. Free, and it runs on your computer.
          </p>

          <div className="mt-8">
            <StartCommand />
            <p style={{ color: 'var(--text-muted)' }} className="mt-2 text-sm">Run it in a terminal: it finds your coding agents, turns the guard on and shows it blocking a fake leak. About a minute.</p>
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              href="/claude-code-cursor-guard"
              style={{ border: '1px solid var(--border-light)', color: 'var(--text-primary)', backgroundColor: 'var(--card)' }}
              className="inline-flex items-center justify-center rounded-md px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-80"
            >
              Claude Code plugin
            </Link>
            <a
              href="#public-scan"
              onClick={event => {
                const target = document.getElementById('public-scan')
                if (!target) return
                event.preventDefault()
                target.scrollIntoView({ behavior: 'smooth', block: 'start' })
                window.setTimeout(() => document.getElementById('public-scan-run')?.focus({ preventScroll: true }), 600)
              }}
              style={{ border: '1px solid var(--border-light)', color: 'var(--text-primary)', backgroundColor: 'var(--card)' }}
              className="inline-flex items-center justify-center rounded-md px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-80"
            >
              Scan an agent free
            </a>
            <button
              onClick={() => openAuth('signUp')}
              style={{ color: 'var(--text-secondary)' }}
              className="inline-flex items-center justify-center rounded-md px-3 py-2.5 text-sm font-semibold transition-colors hover:text-[var(--text-primary)]"
            >
              Create free account
            </button>
            <Link
              href="/report/demo"
              style={{ color: 'var(--text-secondary)' }}
              className="inline-flex items-center justify-center rounded-md px-3 py-2.5 text-sm font-semibold transition-colors hover:text-[var(--text-primary)]"
            >
              View Sample Report
            </Link>
          </div>
        </div>

        <GuardDemo />
      </div>
    </section>
  )
}
