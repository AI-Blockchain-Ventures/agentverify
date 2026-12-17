'use client'

import { Hero } from '@/components/home/Hero'
import { ORGANIZATION_LD, SITE_URL, SOFTWARE_LD, jsonLd } from '@/lib/seo'
import { TrustSignals } from '@/components/home/TrustSignals'
import { ProofStrip } from '@/components/home/ProofStrip'
import { PublicScanDemo } from '@/components/home/PublicScanDemo'
import { ProblemSection } from '@/components/home/ProblemSection'
import { WhyAgentVerify } from '@/components/home/WhyAgentVerify'
import { CategorySection } from '@/components/home/CategorySection'
import { OwaspProfileSection } from '@/components/home/OwaspProfileSection'
import { HowItWorks } from '@/components/home/HowItWorks'
import { WhatYouGet } from '@/components/home/WhatYouGet'
import { SecurityControls } from '@/components/home/SecurityControls'
import { SharingSection } from '@/components/home/SharingSection'
import { UseCases } from '@/components/home/UseCases'
import { CTASection } from '@/components/home/CTASection'
import { LogoMarquee } from '@/components/home/LogoMarquee'
import { SecurityTeamsSection } from '@/components/home/SecurityTeamsSection'
import { AttackTestingSection } from '@/components/home/AttackTestingSection'
import { useAuthNav } from '@/components/auth/useAuthNav'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/components/auth/AuthProvider'

// Structured data for search engines: the site, the company and the product.
const HOME_LD = jsonLd({
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', name: 'Agent Verify', url: SITE_URL, publisher: ORGANIZATION_LD },
    ORGANIZATION_LD,
    { ...SOFTWARE_LD, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: 'Free plan; the guard for Claude Code and Cursor is free' } },
  ],
})

export default function Home() {
  const openAuth = useAuthNav()
  // Signed-in people go straight to their dashboard; the marketing page is for visitors.
  const { user, loading } = useAuth()
  const router = useRouter()
  useEffect(() => { if (!loading && user) router.replace('/dashboard') }, [loading, user, router])

  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: HOME_LD }} />
      <Hero openAuth={openAuth} />
      <LogoMarquee />
      <PublicScanDemo openAuth={openAuth} />
      <AttackTestingSection />
      <ProofStrip />
      <TrustSignals />
      <ProblemSection />
      <WhyAgentVerify />
      <CategorySection />
      <OwaspProfileSection />
      <HowItWorks />
      <WhatYouGet />
      <SecurityControls />
      <SharingSection />
      <UseCases />
      <SecurityTeamsSection />
      <CTASection />
    </main>
  )
}
