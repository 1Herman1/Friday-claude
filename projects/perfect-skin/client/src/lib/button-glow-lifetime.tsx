import { useEffect } from 'react'
import { initButtonGlow } from './button-glow'

export function ButtonGlowLifetime() {
  useEffect(initButtonGlow, [])
  return null
}
