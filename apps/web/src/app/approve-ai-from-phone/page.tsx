import Link from 'next/link'
import type { Metadata } from 'next'
import { TellYourAI } from '@/components/connect/TellYourAI'
import { ORGANIZATION_LD, SOFTWARE_LD, breadcrumbLd, jsonLd, pageMetadata, pageUrl } from '@/lib/seo'

const PATH = '/approve-ai-from-phone'
export const metadata: Metadata = pageMetadata(PATH, 'Approve Claude Code, Cursor & Codex From Your Phone', 'Your AI pauses before it deletes, installs or deploys, and your phone asks you: Allow or Block. Works with Claude Code, Cursor, Codex and Antigravity.')

/* Every line here must stay true to how the guard works (packages/cli/src/codingGuard.ts) and to push.ts. */
const STEPS: Array<[string, string]> = [
  ['Tell your AI to set it up', 'It adds the check and shows you a link. You press Connect. There is no key to copy.'],
  ['Turn on notifications', 'Open Agent Verify on your phone and tap one button. We send a test question so you know it works.'],
  ['Answer when it buzzes', 'You see which AI is asking, what it wants to do and the exact command. Tap Allow or Block.'],
]
const FAQ: Array<[string, string]> = [
  ['Can I approve Claude Code from my phone?', 'Yes. When Claude Code wants to do something risky, such as deleting a folder or installing a package, Agent Verify pauses it and asks your phone. It works the same way with Cursor, Codex, Antigravity and Gemini CLI.'],
  ['What if I don’t answer?', 'After 2 minutes the action is blocked and the AI is told to ask you. Nothing risky goes ahead because you were busy.'],
  ['Does every small thing buzz my phone?', 'No. Normal work like editing code and running tests just runs. Dangerous things, like reading your .env file, are blocked without asking. Only the risky ones in between ask you.'],
  ['Can the AI approve itself?', 'No. Only a person who is logged in can allow. The AI’s own key can’t, and the button inside a notification can only block.'],
  ['Can I stop everything at once?', 'Yes. The Stop all AIs button blocks every connected AI at its next action until you turn them back on. A command that is already running may still finish.'],
  ['Does it work on iPhone and Android?', 'It uses your phone’s browser, so there is no app store download. On an iPhone, first add the page to your Home Screen.'],
  ['What does it cost?', 'The guard and answering from your phone are free. Paid plans add more for people with several AIs, and for teams.'],
]

export default function ApproveFromPhonePage() {
  const ld = { '@context': 'https://schema.org', '@graph': [
    { ...SOFTWARE_LD, url: pageUrl(PATH), offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    breadcrumbLd([['Agent Verify', '/'], ['Approve from your phone', PATH]]), ORGANIZATION_LD,
  ] }
  const main = { color: 'var(--text-primary)' }, soft = { color: 'var(--text-secondary)' }
  return (
    <main style={{ backgroundColor: 'var(--bg)' }} className="min-h-screen px-4 py-12 md:px-6 md:py-16">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <div className="mx-auto max-w-4xl">
        <div className="page-head">
          <h1 style={main} className="mt-3 text-3xl font-semibold tracking-tight md:text-5xl">Approve your AI’s risky moves from your phone</h1>
          <p style={soft} className="mt-5 max-w-3xl text-lg leading-relaxed">Claude Code, Cursor, Codex and Antigravity can work while you’re away. Before one of them deletes, installs or deploys something, it stops and your phone asks you: Allow or Block.</p>
          <div className="mt-8"><TellYourAI note="Paste this into your AI. It does the setup and shows you one link to press Connect." /></div>
        </div>
        <section className="mt-12">
          <h2 style={main} className="text-3xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-6 space-y-4">
            {STEPS.map(([title, text], i) => (
              <li key={title} className="flex gap-4 rounded-2xl p-4" style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)' }}>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold" style={{ backgroundColor: 'var(--tint)', color: 'var(--primary)' }}>{i + 1}</span>
                <div>
                  <p style={main} className="font-semibold">{title}</p>
                  <p style={soft} className="mt-1 text-sm leading-relaxed">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="mt-12">
          <h2 style={main} className="text-3xl font-semibold tracking-tight">Questions people ask</h2>
          <div className="mt-6 space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="rounded-2xl p-4" style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)' }}>
                <summary style={main} className="cursor-pointer font-semibold">{q}</summary>
                <p style={soft} className="mt-2 text-sm leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section>
          <p style={soft} className="mt-12 text-base">See everything it <Link href="/claude-code-cursor-guard" className="underline">blocks, asks about and allows</Link>, or read the <Link href="/docs#coding-agents" className="underline">docs</Link>.</p>
        </section>
      </div>
    </main>
  )
}
