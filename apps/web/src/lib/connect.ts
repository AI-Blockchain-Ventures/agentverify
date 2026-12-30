import type { User } from 'firebase/auth'
import { apiCall } from './v2Api'

export interface ConnectRequest { code: string; name: string; ais: string[]; publicKey: string; status: 'pending' | 'approved' | 'denied'; expiresAt: string }

const EC = { name: 'ECDH', namedCurve: 'P-256' } as const
const to64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const from64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))

/** Locks the key so only the computer that asked can open it (it holds the private half). Matches openSealed in the CLI. */
export async function sealForComputer(key: string, publicKey: string, code: string) {
  const { subtle } = crypto, enc = new TextEncoder()
  const mine = await subtle.generateKey(EC, true, ['deriveBits'])
  const theirs = await subtle.importKey('raw', from64(publicKey), EC, false, [])
  const shared = await subtle.importKey('raw', await subtle.deriveBits({ name: 'ECDH', public: theirs }, mine.privateKey, 256), 'HKDF', false, ['deriveKey'])
  const aes = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(code), info: enc.encode('agentverify-connect-v1') }, shared, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(code) }, aes, enc.encode(key))
  return { key: to64(await subtle.exportKey('raw', mine.publicKey)), iv: to64(iv), data: to64(data) }
}

const path = (code: string) => `/v1/connect/${encodeURIComponent(code)}`
export const readConnect = (user: User, code: string) => apiCall<ConnectRequest>(user, path(code))
export async function answerConnect(user: User, r: ConnectRequest, allow: boolean): Promise<void> {
  if (!allow) { await apiCall(user, path(r.code), { method: 'POST', body: { allow: false } }); return }
  const { getOrCreateApiKey } = await import('./apiKey')
  await apiCall(user, path(r.code), { method: 'POST', body: { allow: true, sealed: await sealForComputer(await getOrCreateApiKey(user), r.publicKey, r.code) } })
}
