// components/AttributionCapture.tsx
// Add <AttributionCapture /> once inside <body> in app/layout.tsx,
// next to <MetaPixel />.
'use client'

import { useEffect } from 'react'
import { captureAttribution } from '@/lib/attribution'

export default function AttributionCapture() {
  useEffect(() => {
    captureAttribution()
  }, [])
  return null
}
