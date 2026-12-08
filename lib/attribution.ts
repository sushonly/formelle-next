// lib/attribution.ts
// Remembers where a visitor came from (first visit and latest visit) so the
// order can record it. Safe to call anywhere: does nothing on the server or
// if the browser blocks storage.

type Touch = {
  source: string
  medium: string | null
  campaign: string | null
  content: string | null
  landing_page: string
  referrer: string | null
  at: string
}

const FIRST_KEY = 'fm_first_touch'
const LAST_KEY = 'fm_last_touch'
const GCLID_KEY = 'fm_gclid'
const FBCLID_KEY = 'fm_fbclid'
const FIRST_TOUCH_DAYS = 90

function read(key: string): Touch | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Touch) : null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
  } catch {
    /* storage blocked: skip */
  }
}

function sourceFromReferrer(ref: string): { source: string; medium: string } | null {
  let host = ''
  try {
    host = new URL(ref).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
  if (!host || host.endsWith('formellewear.com')) return null // internal navigation
  if (host.includes('google.')) return { source: 'google', medium: 'organic' }
  if (host.includes('instagram.')) return { source: 'instagram', medium: 'social' }
  if (host.includes('facebook.') || host === 'l.facebook.com' || host === 'm.facebook.com')
    return { source: 'facebook', medium: 'social' }
  if (host.includes('whatsapp.') || host === 'wa.me') return { source: 'whatsapp', medium: 'social' }
  if (host.includes('bing.')) return { source: 'bing', medium: 'organic' }
  return { source: host, medium: 'referral' }
}

/** Call once on every page load (see AttributionCapture). */
export function captureAttribution() {
  if (typeof window === 'undefined') return

  const params = new URLSearchParams(window.location.search)
  const gclid = params.get('gclid')
  const fbclid = params.get('fbclid')
  if (gclid) write(GCLID_KEY, gclid)
  if (fbclid) write(FBCLID_KEY, fbclid)

  let source = params.get('utm_source')
  let medium = params.get('utm_medium')
  const campaign = params.get('utm_campaign')
  const content = params.get('utm_content')

  if (!source && gclid) {
    source = 'google'
    medium = 'cpc'
  }
  if (!source && fbclid) {
    source = 'meta'
    medium = medium || 'paid'
  }
  if (!source && document.referrer) {
    const inferred = sourceFromReferrer(document.referrer)
    if (inferred) {
      source = inferred.source
      medium = inferred.medium
    }
  }

  const now = new Date()
  const first = read(FIRST_KEY)
  const firstExpired =
    first && now.getTime() - new Date(first.at).getTime() > FIRST_TOUCH_DAYS * 86400000

  // A visit with no source and no outside referrer is internal browsing or a
  // typed-in visit: record "direct" only if we know nothing yet.
  if (!source) {
    if (!first || firstExpired) {
      write(FIRST_KEY, {
        source: 'direct',
        medium: null,
        campaign: null,
        content: null,
        landing_page: window.location.pathname,
        referrer: null,
        at: now.toISOString(),
      })
    }
    return
  }

  const touch: Touch = {
    source,
    medium,
    campaign,
    content,
    landing_page: window.location.pathname,
    referrer: document.referrer || null,
    at: now.toISOString(),
  }

  if (!first || firstExpired || first.source === 'direct') write(FIRST_KEY, touch)
  write(LAST_KEY, touch)
}

/** Spread into the order row when inserting into Supabase `orders`. */
export function getAttribution() {
  if (typeof window === 'undefined') return {}
  const first = read(FIRST_KEY)
  const last = read(LAST_KEY) || first
  let gclid: string | null = null
  let fbclid: string | null = null
  try {
    gclid = localStorage.getItem(GCLID_KEY)
    fbclid = localStorage.getItem(FBCLID_KEY)
  } catch {
    /* storage blocked */
  }
  return {
    first_source: first?.source ?? null,
    first_medium: first?.medium ?? null,
    first_campaign: first?.campaign ?? null,
    first_content: first?.content ?? null,
    first_landing_page: first?.landing_page ?? null,
    first_referrer: first?.referrer ?? null,
    first_seen_at: first?.at ?? null,
    last_source: last?.source ?? null,
    last_medium: last?.medium ?? null,
    last_campaign: last?.campaign ?? null,
    last_content: last?.content ?? null,
    gclid,
    fbclid,
  }
}
