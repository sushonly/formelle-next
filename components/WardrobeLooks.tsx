'use client'
// Opens the wardrobe on the look she chose on the homepage: /wardrobe?look=magn
import { useSearchParams } from 'next/navigation'
import ShopTheLook from '@/components/ShopTheLook'
import type { EntranceLook } from '@/lib/entrance'

export default function WardrobeLooks({ looks }: { looks: EntranceLook[] }) {
  const chosen = useSearchParams().get('look')
  return <ShopTheLook key={chosen} looks={looks} start={Math.max(0, looks.findIndex(l => l.key === chosen))} heading="h1" />
}
