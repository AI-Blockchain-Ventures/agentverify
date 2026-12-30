import Link from 'next/link'

// Added in 2.5: the home page showed nothing from the attack-testing work in 2.2 to 2.4.
const cards: Array<{ label: string; title: string; body: string; code: string; href: string; cta: string }> = [
  {
    label: 'Chat agents',
    title: 'Attack your own agent',
    body: '21 prompt-injection and data-leak attacks, mapped to OWASP, some hidden in real web pages. If your agent falls for one and calls our trap address, you get the proof.',
    code: 'npx agentverify attack http://localhost:3000/chat',
    href: '/attack-test',
    cta: 'Test from the website, free',
  },
  {
    label: 'Coding agents',
    title: 'Try to trick your coding agent',
    body: 'Makes a small practice project with hidden instructions that try to get Claude Code, Cursor or Codex to leak a fake key. Ask your agent to set it up, then see what it did.',
    code: 'npx agentverify attack-coding',
    href: '/docs#attack-testing',
    cta: 'Run the practice trap',
  },
  {
    label: 'Protect',
    title: 'Guard Claude Code in one step',
    body: 'The Claude Code plugin checks every action before it runs and blocks leaking keys, deleting your files and hidden instructions. Free, and it runs on your computer.',
    code: '/plugin install agent-guard --marketplace AI-Blockchain-Ventures/agentverify',
    href: '/claude-code-cursor-guard',
    cta: 'Install the guard',
  },
]

export function AttackTestingSection() {
  return (
    <section id="attack-testing" className="mx-auto max-w-[1320px] min-[1800px]:max-w-[1520px] px-4 py-16 md:px-6 md:py-20">
      <p style={{ color: 'var(--text-secondary)' }} className="text-xs font-semibold uppercase tracking-[0.24em]">Free · Try it now</p>
      <h2 style={{ color: 'var(--text-primary)' }} className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">Try to break your own agent before someone else does.</h2>
      <div className="mt-10 grid gap-6 md:grid-cols-3">
        {cards.map(c => (
          <div key={c.title} style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)' }} className="flex flex-col rounded-3xl p-6 shadow-xl shadow-black/5">
            <div className="mb-4 inline-flex w-fit rounded-full bg-[#7C3AED]/10 px-3 py-1 text-xs font-semibold text-[color:var(--accent-purple-text)]">{c.label}</div>
            <h3 style={{ color: 'var(--text-primary)' }} className="mb-2 font-semibold">{c.title}</h3>
            <p style={{ color: 'var(--text-secondary)' }} className="flex-1 text-sm leading-relaxed">{c.body}</p>
            <code tabIndex={0} aria-label="Example command (scroll to see all)" style={{ backgroundColor: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-primary)' }} className="mt-4 block overflow-x-auto whitespace-nowrap rounded-lg px-3 py-2 font-mono text-xs">{c.code}</code>
            <Link href={c.href} className="mt-4 text-sm font-semibold text-[color:var(--accent-purple-text)] hover:underline">{c.cta} →</Link>
          </div>
        ))}
      </div>
    </section>
  )
}
