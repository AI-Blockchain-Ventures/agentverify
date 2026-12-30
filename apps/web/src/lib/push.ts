import type { User } from 'firebase/auth'
import { apiCall } from './v2Api'

export interface PushDevice { id: string; label: string; addedAt: string; lastSentAt: string | null }
export interface PushInfo { available: boolean; publicKey: string | null; devices: PushDevice[] }
/** on: this device gets notifications. install: an iPhone must first add the page to its Home Screen. */
export type PushState = 'on' | 'off' | 'denied' | 'install' | 'unsupported'

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const installed = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

async function subscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration('/agentverify/')
  return (await reg?.pushManager.getSubscription()) ?? null
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return isIos() && !installed() ? 'install' : 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  return Notification.permission === 'granted' && (await subscription()) ? 'on' : 'off'
}

function deviceName(): string {
  const ua = navigator.userAgent
  const what = /iPhone/.test(ua) ? 'iPhone' : isIos() ? 'iPad' : /Android/.test(ua) ? 'Android phone' : /Windows/.test(ua) ? 'Windows computer' : /Mac/.test(ua) ? 'Mac' : 'Computer'
  const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : 'Safari'
  return `${what} (${browser})`
}

const save = (user: User, sub: PushSubscription) => {
  const j = sub.toJSON()
  return apiCall<PushInfo>(user, '/v1/push', { method: 'POST', body: { endpoint: j.endpoint, keys: j.keys, label: deviceName() } })
}

const sameKey = (a: ArrayBuffer | null | undefined, b: Uint8Array) => !!a && a.byteLength === b.length && new Uint8Array(a).every((x, i) => x === b[i])

/** Turns notifications on for this device. Must be called from a tap: phones refuse to ask otherwise. */
export async function turnOnPush(user: User): Promise<PushInfo> {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Notifications were not allowed. You can still answer here while this page is open.')
  const info = await apiCall<PushInfo>(user, '/v1/push')
  if (!info.available || !info.publicKey) throw new Error('Phone notifications are not switched on yet. Try again soon.')
  await navigator.serviceWorker.register('/agentverify/sw.js', { scope: '/agentverify/' })
  const reg = await navigator.serviceWorker.ready
  const key = Uint8Array.from(atob(info.publicKey.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  let sub = await reg.pushManager.getSubscription()
  if (sub && !sameKey(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  return save(user, sub)
}

/** Phones change their notification address now and then; opening the page tells us the current one. */
export async function refreshPush(user: User): Promise<void> {
  if (!supported() || Notification.permission !== 'granted') return
  const sub = await subscription()
  if (sub) await save(user, sub).catch(() => {})
}

/** Removes notifications for questions that are already answered or out of time. */
export async function clearOldNotifications(waiting: string[]): Promise<void> {
  if (!supported()) return
  const reg = await navigator.serviceWorker.getRegistration('/agentverify/')
  for (const n of (await reg?.getNotifications()) ?? []) if (n.tag.startsWith('apr_') && !waiting.includes(n.tag)) n.close()
}

export async function turnOffPush(user: User): Promise<void> {
  const sub = await subscription()
  if (!sub) return
  await apiCall(user, `/v1/push?endpoint=${encodeURIComponent(sub.endpoint)}`, { method: 'DELETE' })
  await sub.unsubscribe()
}
