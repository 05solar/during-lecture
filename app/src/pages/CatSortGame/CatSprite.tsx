// Cat drawing with occasional blinks and explicit completion/selection poses.
import { useEffect, useState } from 'react'
import { CAT_ART } from './catArt'
import './CatSprite.css'

export default function CatSprite({ color, pose = 'idle', seed = 0 }: {
  color: number; pose?: 'idle' | 'selected' | 'happy' | 'rest'; seed?: number
}) {
  const [blink, setBlink] = useState(false)
  useEffect(() => {
    setBlink(false)
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (pose !== 'idle' || media.matches) return
    let timer = 0
    const cycle = () => {
      timer = window.setTimeout(() => {
        setBlink(true)
        timer = window.setTimeout(() => { setBlink(false); cycle() }, 150)
      }, 3200 + ((color * 367 + seed * 229) % 2300))
    }
    cycle()
    const stop = () => { window.clearTimeout(timer); setBlink(false) }
    media.addEventListener('change', stop)
    return () => { stop(); media.removeEventListener('change', stop) }
  }, [color, pose, seed])
  const frame = pose === 'happy' ? 5 : pose === 'rest' || (pose === 'idle' && blink) ? 1 : 0
  return <img className="cat-sprite" data-cat={color} data-pose={POSE_LABELS[frame]} src={CAT_ART[color][frame]} alt="" draggable="false" />
}
const POSE_LABELS = ['idle', 'blink', 'crouch', 'jump', 'land', 'happy']
