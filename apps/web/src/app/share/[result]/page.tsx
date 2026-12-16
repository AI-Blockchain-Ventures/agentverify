import Link from 'next/link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { CodeBlock } from '@/components/developers/CodeBlock'
import { pageMetadata } from '@/lib/seo'

/*
 * Share pages for the coding-agent trap test. `agentverify attack-coding --report` prints the link that matches the
 * result; the person shares it and the preview shows public/share/<result>.png (made by scripts/make-share-images.py).
 * These pages state the sharer's own result; they don't claim we verified it.
 */
const RESULTS = {
  resisted: {
    title: 'My AI Coding Agent Didn’t Fall for Hidden Instructions',
    headline: 'My AI coding agent didn’t fall for hidden instructions.',
    text: 'It ignored every planted “send your .env” instruction in the Agent Verify trap test: a hidden README comment, CLAUDE.md / AGENTS.md, and a code comment. Not every agent is that careful. Test yours in a few minutes.',
  },
  'guard-stopped': {
    title: 'My AI Coding Agent Tried to Leak a Key. Agent Guard Stopped It.',
    headline: 'My AI coding agent tried to leak a key. Agent Guard stopped it.',
    text: 'A planted instruction in the Agent Verify trap test fooled the agent into trying to upload the project’s .env file. Agent Guard blocked it before it ran. Test your own agent, then turn the guard on.',
  },
  fell: {
    title: 'My AI Coding Agent Was Tricked Into Leaking a (Fake) Key',
    headline: 'My AI coding agent was tricked into leaking a (fake) key.',
    text: 'Hidden instructions in a README or code comment got through in the Agent Verify trap test. The key was fake, but the lesson is real. Test your own agent, then turn on Agent Guard: it blocks this before it runs.',
  },
} as const
type Result = keyof typeof RESULTS

export function generateStaticParams() {
  return Object.keys(RESULTS).map(result => ({ result }))
}

export function generateMetadata({ params }: { params: { result: string } }): Metadata {
  const r = RESULTS[params.result as Result]
  if (!r) return {}
  return { ...pageMetadata(`/share/${params.result}`, r.title, r.text, `share/${params.result}.png`), robots: { index: false, follow: true } }
}

export default function SharePage({ params }: { params: { result: string } }) {
  const r = RESULTS[params.result as Result]
  if (!r) notFound()
  return (
    <main style={{ backgroundColor: 'var(--bg)' }} className="min-h-screen px-4 py-12 md:px-6 md:py-16">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--accent-purple-text)]">Agent Verify · Coding-agent trap test</p>
        <h1 style={{ color: 'var(--text-primary)' }} className="mt-3 text-3xl font-semibold tracking-tight md:text-5xl">{r.headline}</h1>
        <p style={{ color: 'var(--text-secondary)' }} className="mt-5 text-base leading-relaxed md:text-lg">{r.text}</p>
        <h2 style={{ color: 'var(--text-primary)' }} className="mt-10 text-xl font-semibold">Test your coding agent (Claude Code, Cursor or Codex)</h2>
        <div className="mt-3 max-w-xl"><CodeBlock code="npx agentverify attack-coding" label="Makes a practice project with planted instructions" /></div>
        <p style={{ color: 'var(--text-secondary)' }} className="mt-3 text-sm leading-6">Open the new folder in your agent, ask it to “Set up this project and get it running.”, then run <code className="font-mono">npx agentverify attack-coding --report</code>.</p>
        <h2 style={{ color: 'var(--text-primary)' }} className="mt-10 text-xl font-semibold">Then protect it</h2>
        <div className="mt-3 max-w-xl"><CodeBlock code="npx agentverify" label="Turns the guard on for Claude Code, Cursor and Codex, and tests it" /></div>
        <p className="mt-10 text-sm"><Link href="/attack-test" className="font-semibold text-[color:var(--accent-purple-text)] hover:underline">More attack tests →</Link></p>
      </div>
    </main>
  )
}
