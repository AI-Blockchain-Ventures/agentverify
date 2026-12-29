import type { User } from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from './firebase'
import { isRetiredApiKey } from './apiKeyRetirement'

/** The account's working API key, making one if there is none (or the old one was retired). */
export async function getOrCreateApiKey(user: User): Promise<string> {
  const ref = doc(db, 'users', user.uid, 'apiKeys', 'default')
  const snap = await getDoc(ref)
  if (snap.exists() && !isRetiredApiKey(snap.data().createdAt)) return String(snap.data().key)
  const key = 'av_' + crypto.randomUUID().replace(/-/g, ''), createdAt = new Date().toISOString()
  // The index first: a key the server doesn't know yet must never be handed out.
  await setDoc(doc(db, 'apiKeyIndex', key), { uid: user.uid, createdAt })
  await setDoc(ref, { key, uid: user.uid, createdAt })
  return key
}
