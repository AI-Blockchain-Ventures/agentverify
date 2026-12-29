import type { Metadata, Viewport } from 'next'
import { AllowScreen } from '@/components/allow/AllowScreen'
import { pageMetadata } from '@/lib/seo'

export const metadata: Metadata = {
  ...pageMetadata('/allow/', 'Allow or block', 'Answer your AI from your phone: allow or block what it wants to do.'),
  robots: { index: false },
  manifest: '/agentverify/manifest.json',
  appleWebApp: { capable: true, title: 'Agent Verify', statusBarStyle: 'black' },
  icons: { icon: '/agentverify/agentverify-icon.png', apple: '/agentverify/app/apple-180.png' },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#060918' }

export default function AllowPage() {
  return <AllowScreen />
}
