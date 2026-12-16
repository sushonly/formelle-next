// Add-to-bag moment: each piece slips off its hanger into the white Formelle bag.
// Plays over the page, then calls onReveal so the bag drawer opens underneath.
// No libraries. If anything is missing or slow it steps aside and the drawer simply opens.

export interface DropItem { id: number; name: string; size: string; img: string }

// Product id -> cut-out(s) in /public/images/bag: [file, width, height, waist width, waist centre].
// Waist values are only on trousers (they hang from clips).
// A product that is not listed drops in as its product photo instead.
type Piece = [string, number, number, number?, number?]
const CUTOUTS: Record<number, Piece[]> = {
  8: [['8', 370, 620, 0.519, 0.497]],
  23: [['23', 325, 620, 0.609, 0.508]],
  24: [['24', 437, 500]],
  26: [['26', 459, 500]],
  29: [['29', 459, 500]],
  30: [['30', 409, 500]],
  35: [['35', 310, 620, 0.59, 0.498]],
  36: [['36', 361, 500]],
  37: [['37', 313, 620, 0.652, 0.53]],
  45: [['45', 415, 500]],
  34: [['34a', 359, 500], ['34b', 232, 620, 0.78, 0.442]], // coord set: vest, then trouser
}

const DIR = '/images/bag/'
const BAG_RATIO = 565 / 720
const MOUTH_X = 0.405 // centre of the bag opening, as a share of the bag's width
let plays = 0
let playing = false

const cache = new Map<string, Promise<boolean>>()
function load(src: string): Promise<boolean> {
  let p = cache.get(src)
  if (!p) {
    p = new Promise(resolve => {
      const im = new Image()
      im.onload = () => resolve(true)
      im.onerror = () => { cache.delete(src); resolve(false) }
      im.src = src
    })
    cache.set(src, p)
  }
  return p
}
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
const inTime = (p: Promise<boolean>, ms: number) => Promise.race([p, wait(ms).then(() => false)])
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Fetch the bag and this product's cut-out early, so the tap feels instant. */
export function preloadBagDrop(ids: number[]) {
  if (typeof window === 'undefined' || reducedMotion()) return
  const files = ['bag-front', 'bag-back']
  ids.forEach(id => CUTOUTS[id]?.forEach(p => files.push(p[0], p[3] ? 'hanger-trouser' : 'hanger-top')))
  files.forEach(f => load(`${DIR}${f}.webp`))
}

function el(cls: string, parent?: HTMLElement, src?: string) {
  const e = document.createElement(src ? 'img' : 'div')
  e.className = cls
  if (src) { (e as HTMLImageElement).src = src; (e as HTMLImageElement).alt = '' }
  parent?.appendChild(e)
  return e
}

interface Scene { item: DropItem; hanger: HTMLElement | null; cloth: HTMLElement; w: number; top: number }

export async function playBagDrop(items: DropItem[], onReveal: () => void, closing = '') {
  let revealed = false
  const reveal = () => { if (!revealed) { revealed = true; onReveal() } }
  if (playing || !items.length || reducedMotion() || !('animate' in document.body)) return reveal()
  playing = true

  const root = el('bagdrop')
  let skip = false
  const running: Animation[] = []
  const finish = () => { skip = true; running.forEach(a => { try { a.finish() } catch {} }) }
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') finish() }

  try {
    const bagFiles = Promise.all([load(`${DIR}bag-front.webp`), load(`${DIR}bag-back.webp`)]).then(r => r.every(Boolean))
    if (!(await inTime(bagFiles, 1200))) return

    const many = items.reduce((n, i) => n + (CUTOUTS[i.id]?.length || 1), 0) > 2
    const speed = (plays++ ? 1.35 : 1) * (many ? 1.2 : 1) // a quicker take once she has seen it
    const run = (e: Element, frames: Keyframe[], ms: number, easing = 'cubic-bezier(.3,0,.2,1)') => {
      const a = e.animate(frames, { duration: skip ? 1 : ms / speed, easing, fill: 'both' })
      running.push(a)
      return a.finished.then(() => {}, () => {})
    }
    const pause = (ms: number) => (skip ? Promise.resolve() : wait(ms / speed))

    // ── Build the scene ──
    const W = document.documentElement.clientWidth, H = window.innerHeight
    const bagW = Math.min(380, W * 0.82, (H * 0.36) / BAG_RATIO)
    const bagH = bagW * BAG_RATIO
    const bagTop = H * 0.88 - bagH
    const bagLeft = Math.min(W / 2 - bagW * MOUTH_X, W - bagW - 10)
    const midX = bagLeft + bagW * MOUTH_X
    const railY = Math.max(24, H * 0.09)
    const room = bagTop + bagH * 0.1 - railY // rail to bag opening
    const place = (e: HTMLElement) =>
      Object.assign(e.style, { left: `${bagLeft}px`, top: `${bagTop}px`, width: `${bagW}px`, height: `${bagH}px` })

    el('bagdrop-rail', root).style.top = `${railY}px`
    const shadow = el('bagdrop-shadow', root)
    const back = el('bagdrop-bag', root, `${DIR}bag-back.webp`)
    const hangers = el('bagdrop-layer', root)
    const clip = el('bagdrop-clip', root)
    const clips = el('bagdrop-layer', root) // trouser clips sit in front of the waistband
    const front = el('bagdrop-bag', root, `${DIR}bag-front.webp`)
    const caption = el('bagdrop-caption', root)
    ;[shadow, back, front].forEach(place)
    clip.style.height = `${bagTop + bagH * 0.86}px`
    caption.setAttribute('role', 'status')
    caption.style.top = `${H * 0.905}px`

    const scene: Scene[] = []
    for (const item of items) {
      for (const cut of CUTOUTS[item.id] || [null]) {
        const ready = cut ? await inTime(load(`${DIR}${cut[0]}.webp`), 1200) : false
        let cloth: HTMLElement, hanger: HTMLElement | null = null
        let w: number, h: number, top: number
        if (cut && ready) {
          const [file, cw, ch, waist, centre = 0.5] = cut
          h = Math.min(room * (waist ? 0.8 : 0.84), bagW * (waist ? 1.15 : 0.86))
          w = (h * cw) / ch
          if (w > bagW * 0.8) { h *= (bagW * 0.8) / w; w = bagW * 0.8 }
          const hw = waist ? w * waist * 1.04 : w * 0.6
          const hh = hw * (waist ? 126 / 256 : 146 / 275)
          top = railY - hh * 0.04 + hh * (waist ? 0.84 : 0.42)
          cloth = el('bagdrop-cloth', clip, `${DIR}${file}.webp`)
          cloth.style.left = `${midX - w * (waist ? centre : 0.5)}px`
          hanger = el('bagdrop-hanger', waist ? clips : hangers, `${DIR}${waist ? 'hanger-trouser' : 'hanger-top'}.webp`)
          Object.assign(hanger.style, { width: `${hw}px`, height: `${hh}px`, left: `${midX - hw / 2}px`, top: `${railY - hh * 0.04}px` })
        } else {
          h = Math.min(room * 0.76, bagW * 0.8)
          w = h * 0.78
          top = railY + 20
          cloth = el('bagdrop-cloth bagdrop-photo', clip, item.img)
          cloth.style.left = `${midX - w / 2}px`
        }
        Object.assign(cloth.style, { top: `${top}px`, width: `${w}px`, height: `${h}px` })
        if (scene.length) [cloth, hanger].forEach(e => { if (e) e.style.transform = 'translateX(100vw)' })
        scene.push({ item, hanger, cloth, w, top })
      }
    }

    document.body.appendChild(root)
    root.addEventListener('click', finish)
    window.addEventListener('keydown', onKey)

    // ── Play ──
    const bag = [back, front]
    run(root, [{ opacity: 0 }, { opacity: 1 }], 220)
    run(shadow, [{ opacity: 0 }, { opacity: 1 }], 560)
    await Promise.all(bag.map(b => run(b, [
      { transform: `translateY(${H - bagTop + 20}px)` },
      { transform: 'translateY(-9px)', offset: 0.78 },
      { transform: 'none' },
    ], 560)))

    for (let i = 0; i < scene.length; i++) {
      const { item, hanger, cloth, w, top } = scene[i]
      if (i) {
        const before = scene[i - 1].hanger
        await Promise.all([
          before && run(before, [{ transform: 'none' }, { transform: 'translateX(-100vw)' }], 320),
          ...[cloth, hanger].map(e => e && run(e, [{ transform: 'translateX(100vw)' }, { transform: 'none' }], 320)),
        ])
      }
      const narrow = Math.min(1, (bagW * 0.6) / w)
      const fall = bagTop + bagH * 0.2 - top
      if (hanger) run(hanger, [0, 0, -8, 6, -4, 2, 0].map(d => ({ transform: `rotate(${d}deg)` })), 1100, 'ease-out')
      const landed = run(cloth, [
        { transform: 'none' },
        { transform: 'translateY(-10px) rotate(-1.5deg)', offset: 0.2 },
        { transform: `translateY(${fall * 0.3}px) scale(${(1 + narrow) / 2}, 1) rotate(2.5deg)`, offset: 0.52 },
        { transform: `translateY(${fall}px) scale(${narrow}, .96) rotate(0deg)` },
      ], 760, 'cubic-bezier(.45,0,.75,1)').then(() => {
      cloth.style.visibility = 'hidden'
      caption.replaceChildren(
        Object.assign(document.createElement('span'), { className: 'bagdrop-name', textContent: item.name }),
        Object.assign(document.createElement('span'), { className: 'bagdrop-size', textContent: `Size ${item.size}` }),
      )
      bag.forEach(b => run(b, [
        { transform: 'none' }, { transform: 'scale(1.025,.955)' }, { transform: 'scale(.992,1.015)' }, { transform: 'none' },
      ], 280))
      })
      // the next piece arrives while this one is still falling
      if (i < scene.length - 1) { await pause(470); continue }
      await landed
      if (closing && i === scene.length - 1) { await pause(260); caption.replaceChildren(Object.assign(document.createElement('span'), { className: 'bagdrop-name', textContent: closing })); await pause(900) }
      else await pause(i < scene.length - 1 ? 200 : 520)
    }

    reveal() // the drawer opens underneath, then the scene clears
    await run(root, [{ opacity: 1 }, { opacity: 0 }], 320)
  } catch {
    // a flourish must never get in the way of the bag
  } finally {
    reveal()
    window.removeEventListener('keydown', onKey)
    root.remove()
    playing = false
  }
}
