// The Entrance (homepage and wardrobe): one woman, one boardroom, a different outfit on every swipe.
// This file only says which pieces make each look. Names, prices, sizes and details
// always come from the products table, so admin changes show up here by themselves.
//
// To add a look: put its photo in /public/images/entrance, then add an entry to LOOKS.
import type { Product } from '@/lib/types'
import { ALL_SIZES, isFullySoldOut } from '@/lib/stock'

export interface EntrancePiece {
  id: number
  name: string
  short: string
  slug: string
  category: string
  price: number
  was: number | null
  soldOut: string[]
  photo: string // product photo, used in the bag
  cutout: string // garment on its own, for the small picture
  tile: string // colour behind it
  worn: string // close-up of her wearing it
  hanger: string // the hanger shot: always the 2nd photo on the product
  description: string
  fabric: string
  fit: string
  details: string[]
  care: string[]
}

export interface EntranceLook {
  key: string
  identity: string
  line: string
  image: string
  pieces: EntrancePiece[]
  /** Where the top ends and the trouser starts, in the photo's own pixels (0 = one piece). */
  waist: number
  /** An optional layer. Adding it changes the photo and what the room reads. */
  extra: { piece: EntrancePiece; identity: string; line: string; image: string } | null
}

const DIR = '/images/entrance/'

const LINES: Record<string, string> = {
  Authoritative: 'Take me seriously.',
  Magnetic: 'You remember me.',
  Confident: 'I know what I’m doing.',
  Bold: 'I’m not afraid to be seen.',
  Effortless: 'I didn’t have to try too hard.',
  Composed: 'I’ve got this under control.',
}

interface LookRecipe {
  key: string
  identity: string
  ids: number[]
  waist: number
  worn?: Record<number, string>
  extra?: { id: number; key: string; identity: string }
}

const LOOKS: LookRecipe[] = [
  { key: 'magn', identity: 'Magnetic', ids: [30, 37], waist: 940 },
  { key: 'auth', identity: 'Authoritative', ids: [34], waist: 0 },
  { key: 'conf', identity: 'Confident', ids: [45, 35], waist: 765 },
  { key: 'bold', identity: 'Bold', ids: [36, 37], waist: 950, worn: { 37: 'worn-37b' } },
  { key: 'eff', identity: 'Effortless', ids: [29, 23], waist: 968 },
  { key: 'noir', identity: 'Composed', ids: [26, 8], waist: 785, extra: { id: 24, key: 'noirx', identity: 'Authoritative' } },
]

// Product id -> [cut-out in /public/images/bag, colour behind it]
const TILES: Record<number, [string, string]> = {
  8: ['8', '#d6d2cb'],
  23: ['23', '#efe8de'],
  24: ['24', '#e8ddd0'],
  26: ['26', '#d9cbb9'],
  29: ['29', '#dbe2f0'],
  30: ['30', '#ecd8d1'],
  34: ['34a', '#dfcdbf'],
  35: ['35', '#d3d8e2'],
  36: ['36', '#d9cbb9'],
  37: ['37', '#cdb9a2'],
  45: ['45', '#c9b49c'],
}

function toPiece(p: Product, worn = `worn-${p.id}`): EntrancePiece {
  const [file, tile] = TILES[p.id]
  const was = Number(p.original_price) || 0
  // Admin rows are sometimes typed "Xs" or "XXXl"
  const gone = new Set((p.sold_out_sizes || []).map(s => s.trim().toUpperCase()))
  return {
    id: p.id,
    name: p.name,
    short: p.name.replace(/^The /, '').replace(/\s*-\s*/, ', '),
    slug: p.slug,
    category: p.category,
    price: Number(p.price),
    was: was > Number(p.price) ? was : null,
    soldOut: ALL_SIZES.filter(s => gone.has(s)),
    photo: p.images?.[0] || '',
    cutout: `/images/bag/${file}.webp`,
    tile,
    worn: `${DIR}${worn}.webp`,
    hanger: p.images?.[1] || p.images?.[0] || '',
    description: p.description || '',
    fabric: p.fabric || '',
    fit: p.fit_notes || '',
    details: p.details || [],
    care: p.care || [],
  }
}

/** Looks she can actually buy: one is left out when a piece is hidden or fully sold out. */
export function buildEntrance(products: Product[]): EntranceLook[] {
  const byId = new Map(products.filter(p => TILES[p.id] && !isFullySoldOut(p)).map(p => [p.id, p]))
  return LOOKS.flatMap(look => {
    const found = look.ids.map(id => byId.get(id))
    if (!found.every((p): p is Product => !!p)) return []
    const extra = look.extra && byId.get(look.extra.id)
    return [{
      key: look.key,
      identity: look.identity,
      line: LINES[look.identity],
      image: `${DIR}${look.key}.webp`,
      pieces: found.map(p => toPiece(p, look.worn?.[p.id])),
      waist: look.waist,
      extra: look.extra && extra
        ? { piece: toPiece(extra), identity: look.extra.identity, line: LINES[look.extra.identity], image: `${DIR}${look.extra.key}.webp` }
        : null,
    }]
  })
}
