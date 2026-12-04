import type { Metadata } from 'next'
import { SOFTWARE_LD, jsonLd, pageMetadata, pageUrl } from '@/lib/seo'
import { plans } from '@/lib/pricing'

export const metadata: Metadata = pageMetadata('/pricing', 'Pricing', 'Agent Verify pricing: free AI agent security scans, Pro at $19.99/month with step-by-step fixes and corrected code, and Team plans for organizations.')

// The plans as schema.org offers, read from the same price list the page shows (lib/pricing.ts).
// Plans without a number price ("Contact us") are left out.
const offers = plans.flatMap(p => {
  const amount = Number(p.price.replace(/[^0-9.]/g, ''))
  if (!/\d/.test(p.price) || Number.isNaN(amount)) return []
  const perSeat = /seat/i.test(p.period ?? '')
  return [{
    '@type': 'Offer',
    name: p.name,
    price: amount.toFixed(2),
    priceCurrency: 'USD',
    url: pageUrl('/pricing'),
    ...(amount > 0 ? { priceSpecification: { '@type': 'UnitPriceSpecification', price: amount.toFixed(2), priceCurrency: 'USD', billingDuration: 'P1M', ...(perSeat ? { unitText: 'seat' } : {}) } } : {}),
  }]
})

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ '@context': 'https://schema.org', ...SOFTWARE_LD, offers }) }} />
      {children}
    </>
  )
}
