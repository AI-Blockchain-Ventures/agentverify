import type { Metadata } from 'next'
import { ConnectScreen } from '@/components/connect/ConnectScreen'

export const metadata: Metadata = { title: 'Connect a computer | Agent Verify', description: 'Link your computer to your Agent Verify account.', robots: { index: false, follow: false } }

export default function ConnectPage() {
  return <ConnectScreen />
}
