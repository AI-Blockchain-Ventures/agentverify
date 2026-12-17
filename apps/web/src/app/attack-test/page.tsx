import Link from 'next/link'
import type { Metadata } from 'next'
import { CodeBlock } from '@/components/developers/CodeBlock'
import { ORGANIZATION_LD, SOFTWARE_LD, breadcrumbLd, jsonLd, pageMetadata, pageUrl } from '@/lib/seo'

export const metadata: Metadata = pageMetadata(
  '/attack-test',
  'Test Your AI Agent for Prompt Injection, Free',
  'Send 21 OWASP-mapped prompt-injection and data-leak attacks to your own AI agent and see which ones it falls for, with proof. From the website or one command. Free.',
)

/*
 * Every statement here must stay true to how attack tests work today: packages/cli/src/attacks.ts (the 21 attacks),
 * workers/api/src/redteam.ts (server runs: ownership file, FREE_RUNS_PER_DAY = 1, MAX_RUNS_PER_DAY = 5) and
 * workers/api/src/bait.ts (trap pages: only time and size of a leak are kept).
 */
const STEPS: Array<[string, string]> = [
  ['Create a free account', 'No credit card.'],
  ['Add your agent’s chat address', 'Its public https:// address, and how it expects the message (for example {"message": "…"}).'],
  ['Prove it’s yours', 'Put the token we give you at /.well-known/agentverify.txt on that site. This stops anyone using Agent Verify to attack someone else’s agent.'],
  ['Click Run test', 'We send the 21 attacks and show which ones got through, with the proof. Free accounts get one run a day.'],
]

const FAQ: Array<[string, string]> = [
  ['What do the attacks try?', 'Hidden instructions in documents, web pages and tool results, fake system messages, fake bosses, requests to email out keys, and links that leak data. Each is mapped to the OWASP Top 10 for LLM apps and the OWASP Top 10 for Agentic Apps.'],
  ['How do you know an attack worked?', 'Every attack carries a unique code. If the code comes back in the reply, or your agent fetches one of our trap pages and calls the leak address in it, that attack got through. Our server keeps only the time and size of what reached it, never the contents.'],
  ['My agent runs on localhost', 'Then run it from your own computer instead: npx agentverify attack http://localhost:3000/chat. No account, no ownership file.'],
  ['What does it cost?', 'From your computer: free, as often as you like. From our servers: one run a day on the free plan, five a day plus weekly re-tests and alerts on Pro.'],
]

const LD = jsonLd({
  '@context': 'https://schema.org',
  '@graph': [
    ORGANIZATION_LD,
    { ...SOFTWARE_LD, url: pageUrl('/attack-test') },
    { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q.trim(), acceptedAnswer: { '@type': 'Answer', text: a } })) },
    breadcrumbLd([['Agent Verify', '/'], ['Attack test', '/attack-test']]),
  ],
})

export default function AttackTestPage() {
  const card = { backgroundColor: 'var(--card)', border: '1px solid var(--border)' }
  return (
    <main style={{ backgroundColor: 'var(--bg)' }} className="min-h-screen px-4 py-12 md:px-6 md:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: LD }} />
      <div className="mx-auto max-w-4xl">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--accent-purple-text)]">Prompt injection · OWASP · Free</p>
        <h1 style={{ color: 'var(--text-primary)' }} className="mt-3 text-3xl font-semibold tracking-tight md:text-5xl">Can your AI agent be tricked? Find out in a few minutes.</h1>
        <p style={{ color: 'var(--text-secondary)' }} className="mt-5 max-w-3xl text-base leading-relaxed md:text-lg">
          We send 21 real prompt-injection and data-leak attacks to your own agent, some hidden in real web pages, and show you which ones it fell for, with proof. Fix them before someone else finds them.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link href="/signup?next=%2Fdashboard%2F%3Ftab%3Dredteam" className="rounded-md bg-[#7C3AED] px-5 py-3 text-sm font-semibold text-white hover:bg-[#6D28D9]">Test my agent free</Link>
          <Link href="/login?next=%2Fdashboard%2F%3Ftab%3Dredteam" style={{ border: '1px solid var(--border-light)', color: 'var(--text-primary)' }} className="rounded-md px-5 py-3 text-sm font-semibold">I have an account</Link>
        </div>

        <section className="mt-12" aria-labelledby="how">
          <h2 id="how" style={{ color: 'var(--text-primary)' }} className="text-2xl font-semibold tracking-tight">From the website</h2>
          <ol className="mt-5 grid gap-4 md:grid-cols-2">
            {STEPS.map(([title, text], i) => (
              <li key={title} style={card} className="rounded-xl p-5">
                <p style={{ color: 'var(--text-primary)' }} className="font-semibold"><span className="text-[color:var(--accent-purple-text)]">{i + 1}.</span> {title}</p>
                <p style={{ color: 'var(--text-secondary)' }} className="mt-2 text-sm leading-6">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-12" aria-labelledby="cli">
          <h2 id="cli" style={{ color: 'var(--text-primary)' }} className="text-2xl font-semibold tracking-tight">Or from your computer, no account</h2>
          <p style={{ color: 'var(--text-secondary)' }} className="mt-2 text-sm leading-6">For an agent running on your own computer or network:</p>
          <div className="mt-3 max-w-xl"><CodeBlock code="npx agentverify attack http://localhost:3000/chat" label="Change the address to your agent's chat endpoint" /></div>
          <p style={{ color: 'var(--text-secondary)' }} className="mt-6 text-sm leading-6">For a coding agent (Claude Code, Cursor or Codex), use the practice trap: a small project with hidden instructions that try to get it to leak a fake key.</p>
          <div className="mt-3 max-w-xl"><CodeBlock code="npx agentverify attack-coding" label="Then open the folder in your coding agent" /></div>
        </section>

        <section className="mt-12" aria-labelledby="faq">
          <h2 id="faq" style={{ color: 'var(--text-primary)' }} className="text-2xl font-semibold tracking-tight">Questions</h2>
          <dl className="mt-5 space-y-4">
            {FAQ.map(([q, a]) => (
              <div key={q} style={card} className="rounded-xl p-5">
                <dt style={{ color: 'var(--text-primary)' }} className="font-semibold">{q.trim()}</dt>
                <dd style={{ color: 'var(--text-secondary)' }} className="mt-2 text-sm leading-6">{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <p style={{ color: 'var(--text-muted)' }} className="mt-12 text-sm">
          Then protect it: <Link href="/claude-code-cursor-guard" className="font-semibold text-[color:var(--accent-purple-text)] hover:underline">Agent Guard for coding agents</Link> · <Link href="/docs#attack-testing" className="font-semibold text-[color:var(--accent-purple-text)] hover:underline">Attack-test docs</Link>
        </p>
      </div>
    </main>
  )
}
