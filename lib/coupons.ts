// lib/coupons.ts — discount codes accepted at checkout.
// To add a code, add a line. To end one, delete it or set an `expires` date (YYYY-MM-DD, last valid day).

// A code takes either `percent` (e.g. 10 = 10% off) or `flat` (rupees off), not both.
interface Coupon {
  percent?: number
  flat?: number
  expires?: string
}

const COUPONS: Record<string, Coupon> = {
  FORMELLE10: { percent: 10, expires: '2026-11-31' },
  EARLY500: { flat: 500 },
}

export interface AppliedCoupon {
  code: string
  percent?: number
  flat?: number
  discount: number
  label: string // shown at checkout, e.g. "10% off" or "₹500 off"
}

export function checkCoupon(input: string, subtotal: number): { coupon?: AppliedCoupon; error?: string } {
  const code = input.trim().toUpperCase()
  if (!code) return { error: 'Enter a code.' }
  const c = COUPONS[code]
  if (!c) return { error: 'That code isn’t valid.' }
  if (c.expires && new Date() > new Date(`${c.expires}T23:59:59+05:30`)) {
    return { error: 'That code has expired.' }
  }
  if (c.flat) {
    // Never take more off than the order is worth
    const discount = Math.min(c.flat, subtotal)
    return { coupon: { code, flat: c.flat, discount, label: `₹${c.flat.toLocaleString('en-IN')} off` } }
  }
  const percent = c.percent ?? 0
  return { coupon: { code, percent, discount: Math.round((subtotal * percent) / 100), label: `${percent}% off` } }
}
