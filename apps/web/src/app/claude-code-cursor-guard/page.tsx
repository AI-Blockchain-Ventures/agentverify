import Link from 'next/link'
import type { Metadata } from 'next'
import { CodeBlock } from '@/components/developers/CodeBlock'
import { ORGANIZATION_LD, SOFTWARE_LD, breadcrumbLd, jsonLd, pageMetadata, pageUrl } from '@/lib/seo'

export const metadata: Metadata = pageMetadata(
  '/claude-code-cursor-guard',
  'Claude Code, Cursor & Codex Guard: Block .env Reads',
  'Stop Claude Code, Cursor and Codex from reading .env files and keys, sending secrets out, deleting folders or force-pushing to main. One command, free.',
)

/*
 * Every statement here must stay true to how the guard works today (packages/cli/src/codingGuard.ts and
 * codingGuardCli.ts). Speeds were measured on 2026-12-01: ~0.1 s per check installed globally, ~1.5 s via npx.
 */
const BLOCKED = [
  'Reading .env files, SSH keys and cloud credentials',
  'Sending secrets or keys to a web address',
  'Deleting whole folders or wiping a disk',
  'Piping a download straight into a shell (curl … | sh)',
  'Force-pushing to main or master',
  'Running hidden, encoded commands',
  'The agent changing the guard’s own settings',
]
const ASKS = [
  'Installing packages',
  'Deploys (Terraform, kubectl, Vercel and others)',
  'Pushing straight to main',
  'Editing CI workflows',
  'MCP tools that delete, pay or send',
]
const SNEAKY = [
  ['Wildcards', 'cat .en* is caught, not just cat .env.'],
  ['Encoded commands', 'base64-decoded text piped into a shell is blocked.'],
  ['Scripts that read your keys', 'If the agent writes code that opens a secret file, you are asked first.'],
  ['Shell, not just tools', 'It checks what a shell command actually does, not only the name of the tool.'],
] as const

const FAQ: Array<[string, string]> = [
  ['Is it free?', 'Yes. The guard for Claude Code, Cursor, Codex, Gemini CLI and Antigravity is free, including the local log. Company-wide rules for every teammate are part of the Team plan.'],
  ['Does it slow my agent down?', 'Each check runs on your own computer. Installed with npm install -g agentverify, a check takes about a tenth of a second. Through npx it takes about a second and a half, because npx starts up each time.'],
  ['Does my code leave my computer?', 'No. The checks run locally. Only if you set AGENTVERIFY_API_KEY are decisions sent to your dashboard, and commands are masked first so keys and tokens are not sent.'],
  ['Which tools does it work with?', 'Claude Code, Cursor, OpenAI Codex, Gemini CLI and Google Antigravity. It checks shell commands, file reads, file edits and MCP tool calls before they run.'],
  ['Can the agent turn it off?', 'No. Changing the guard’s settings files is one of the blocked actions, so the agent cannot remove or loosen it on its own.'],
  ['How is this different from Claude Code’s permission settings?', 'Permission lists match tool names and file patterns you write by hand. The guard also looks inside shell commands and the code the agent writes, catches wildcards and encoded commands, and works the same way in Cursor.'],
  ['How do I see what was blocked?', 'Run npx agentverify@latest log on that computer, or set AGENTVERIFY_API_KEY to see every decision live on your dashboard.'],
  ['How do I remove it?', 'Delete the Agent Verify lines from .claude/settings.json and .cursor/hooks.json in your project (and the .agentverify folder if you want). The agent cannot do this for you, by design.'],
]

export default function GuardPage() {
  const card = { backgroundColor: 'var(--card)', border: '1px solid var(--border)' }
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { ...SOFTWARE_LD, url: pageUrl('/claude-code-cursor-guard'), offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
      { '@type': 'HowTo', name: 'Protect a project from Claude Code and Cursor', totalTime: 'PT1M', step: [
        { '@type': 'HowToStep', name: 'Run one command in your project', text: 'npx agentverify@latest protect' },
        { '@type': 'HowToStep', name: 'Restart Claude Code or Cursor', text: 'Fully quit and reopen the app so it loads the new hooks.' },
        { '@type': 'HowToStep', name: 'See what was blocked', text: 'npx agentverify@latest log' },
      ] },
      { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
      breadcrumbLd([['Agent Verify', '/'], ['Claude Code & Cursor guard', '/claude-code-cursor-guard']]),
      ORGANIZATION_LD,
    ],
  }

  return (
    <main style={{ backgroundColor: 'var(--bg)' }} className="min-h-screen px-4 py-12 md:px-6 md:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <div className="mx-auto max-w-4xl">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--accent-purple-text)]">Claude Code · Cursor · Codex · Gemini CLI · Antigravity · Free</p>
        <h1 style={{ color: 'var(--text-primary)' }} className="mt-3 text-3xl font-semibold tracking-tight md:text-5xl">Stop your AI coding agent from leaking secrets or breaking things</h1>
        <p style={{ color: 'var(--text-secondary)' }} className="mt-5 max-w-3xl text-base leading-relaxed md:text-lg">
          Claude Code, Cursor and Codex run commands on your computer. The same agent that runs your tests can read your <code className="font-mono">.env</code> file, force-push over your team&apos;s work, or install a package nobody checked. Agent Verify checks every command, file read, file edit and MCP tool call <strong>before</strong> it runs.
        </p>
        <div className="mt-7 max-w-xl"><CodeBlock code="npx agentverify" label="Run once: it finds your coding agents, turns the guard on and tests it" /></div>
        <p style={{ color: 'var(--text-muted)' }} className="mt-3 text-sm">Then start a new Claude Code, Cursor or Codex session. That&apos;s it. (Codex: type /hooks once and approve it.)</p>
        <p style={{ color: 'var(--text-secondary)' }} className="mt-6 text-sm font-semibold">Using Claude Code? Install it as a plugin instead, for every project at once:</p>
        <div className="mt-2 max-w-xl"><CodeBlock code="/plugin install agent-guard --marketplace AI-Blockchain-Ventures/agentverify" label="Type this in Claude Code" /></div>

        <section className="mt-12 grid gap-4 md:grid-cols-3" aria-label="What the guard does">
          <div style={card} className="rounded-3xl p-5">
            <h2 className="text-base font-semibold text-[color:var(--accent-red-text)]">Blocked</h2>
            <ul style={{ color: 'var(--text-secondary)' }} className="mt-3 space-y-2 text-sm">{BLOCKED.map(b => <li key={b}>✕ {b}</li>)}</ul>
          </div>
          <div style={card} className="rounded-3xl p-5">
            <h2 className="text-base font-semibold text-[color:var(--accent-purple-text)]">Asks you first</h2>
            <ul style={{ color: 'var(--text-secondary)' }} className="mt-3 space-y-2 text-sm">{ASKS.map(b => <li key={b}>? {b}</li>)}</ul>
          </div>
          <div style={card} className="rounded-3xl p-5">
            <h2 className="text-base font-semibold text-[color:var(--accent-green-text)]">Untouched</h2>
            <p style={{ color: 'var(--text-secondary)' }} className="mt-3 text-sm leading-relaxed">Normal work runs as before: running tests, building, editing your code, reading project files. No extra prompts for everyday commands.</p>
          </div>
        </section>

        <section className="mt-12">
          <h2 style={{ color: 'var(--text-primary)' }} className="text-2xl font-semibold tracking-tight">It catches the sneaky versions too</h2>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {SNEAKY.map(([t, d]) => (
              <div key={t} style={card} className="rounded-2xl p-4">
                <p style={{ color: 'var(--text-primary)' }} className="text-sm font-semibold">{t}</p>
                <p style={{ color: 'var(--text-muted)' }} className="mt-1 text-sm">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12">
          <h2 style={{ color: 'var(--text-primary)' }} className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol style={{ color: 'var(--text-secondary)' }} className="mt-4 space-y-3 text-sm leading-relaxed">
            <li><strong style={{ color: 'var(--text-primary)' }}>1. One command adds a check to each app.</strong> <code className="font-mono">protect</code> writes the hook settings Claude Code and Cursor already support (<code className="font-mono">.claude/settings.json</code> and <code className="font-mono">.cursor/hooks.json</code>) plus a rules file, <code className="font-mono">.agentverify/policy.json</code>. Commit them and everyone on the project gets the same protection.</li>
            <li><strong style={{ color: 'var(--text-primary)' }}>2. Before each action, the app asks Agent Verify.</strong> The check runs on your computer and answers allow, block or ask. A block comes with a reason, so the agent tells you why instead of trying another way.</li>
            <li><strong style={{ color: 'var(--text-primary)' }}>3. Every decision is saved.</strong> See what was blocked with <code className="font-mono">npx agentverify@latest log</code>, or live on your dashboard with a free account.</li>
          </ol>
        </section>

        <section style={card} className="mt-12 rounded-3xl p-6">
          <h2 style={{ color: 'var(--text-primary)' }} className="text-xl font-semibold">For teams</h2>
          <ul style={{ color: 'var(--text-secondary)' }} className="mt-3 space-y-2 text-sm">
            <li>• <strong>Company rules:</strong> set them once on the dashboard and every developer&apos;s coding agent follows them within five minutes.</li>
            <li>• <strong>Approvals from your phone:</strong> when nobody is at the computer, the agent pauses until someone taps Approve or Deny.</li>
            <li>• <strong>Live activity:</strong> see what every developer&apos;s AI agent did, with secrets masked.</li>
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/signup" className="rounded-2xl bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9]">Create a free account</Link>
            <Link href="/pricing" style={{ border: '1px solid var(--border)', color: 'var(--text-primary)' }} className="rounded-2xl px-5 py-2.5 text-sm font-semibold hover:opacity-80">See the Team plan</Link>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="badge">
          <h2 id="badge" style={{ color: 'var(--text-primary)' }} className="text-2xl font-semibold tracking-tight">Show it in your README</h2>
          <p style={{ color: 'var(--text-secondary)' }} className="mt-2 text-sm leading-6">Let contributors know AI agents working on your project are guarded. Paste this into your README:</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <p className="mt-3"><img src="/agentverify/badges/agent-guard.svg" alt="Protected by Agent Guard" width={186} height={20} /></p>
          <div className="mt-3 max-w-3xl"><CodeBlock code="[![Protected by Agent Guard](https://aimodularity.com/agentverify/badges/agent-guard.svg)](https://aimodularity.com/agentverify/claude-code-cursor-guard/)" label="Markdown for your README" /></div>
        </section>

        <section className="mt-12">
          <h2 style={{ color: 'var(--text-primary)' }} className="text-2xl font-semibold tracking-tight">Questions</h2>
          <div className="mt-4 space-y-2">
            {FAQ.map(([q, a]) => (
              <details key={q} style={card} className="rounded-2xl px-5 py-4">
                <summary style={{ color: 'var(--text-primary)' }} className="cursor-pointer text-sm font-semibold">{q}</summary>
                <p style={{ color: 'var(--text-secondary)' }} className="mt-2 text-sm leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <p style={{ color: 'var(--text-muted)' }} className="mt-12 text-sm">
          Full setup options are in the <Link href="/docs#coding-agents" className="underline underline-offset-2">docs</Link>. Building your own agent instead? See <Link href="/developers#guard" className="underline underline-offset-2">Agent Guard for your own agents</Link>.
        </p>
      </div>
    </main>
  )
}
