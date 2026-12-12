import Image from 'next/image'
import type { CSSProperties } from 'react'

// Only the site's own files go through Vercel's image optimizer.
// Admin uploads (Supabase storage) are shown directly: the admin panel already
// shrinks them to WebP on upload, and this way Vercel's monthly image allowance
// running out can never leave a product photo blank.
const OPTIMIZABLE = /^\/(?!\/)/

type Props = {
  src: string
  alt: string
  className?: string
  style?: CSSProperties
  /** Rough display width, e.g. "(max-width: 768px) 100vw, 50vw". Smaller = lighter download. */
  sizes?: string
  /** Above-the-fold image: load immediately, no lazy loading. */
  preload?: boolean
  width?: number
  height?: number
}

export default function Img({ src, alt, className, style, sizes = '100vw', preload = false, width = 1200, height = 1500 }: Props) {
  if (!src || !OPTIMIZABLE.test(src)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={className} style={style} loading={preload ? 'eager' : 'lazy'} />
  }
  return (
    <Image
      src={src}
      alt={alt}
      className={className}
      style={style}
      sizes={sizes}
      width={width}
      height={height}
      preload={preload}
      loading={preload ? undefined : 'lazy'}
    />
  )
}
