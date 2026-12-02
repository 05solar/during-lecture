// Measured, staggered group jumps. Logical moves are committed once; animation is visual only.
import { CAT_ART, POSES } from './catArt'
export type Flight = {
  color: number
  target: number
  cats: { slot: number; start: { x: number; y: number; width: number; height: number } }[]
}

export function animateCats(root: HTMLDivElement, flight: Flight, finish: () => void): () => void {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reduced.matches) { finish(); return () => {} }
  const bounds = root.getBoundingClientRect()
  const paths = flight.cats.map(({ slot, start }, index) => {
    const sprite = root.querySelector<HTMLImageElement>(`[data-flight="${index}"]`)
    const target = root.querySelector(`[data-row="${flight.target}"] [data-slot="${slot}"] img`)
    if (!sprite || !target) return null
    const end = target.getBoundingClientRect()
    return { sprite, start, end, index,
      dx: end.x - start.x + (end.width - start.width) / 2,
      dy: end.y - start.y + end.height - start.height }
  })
  if (paths.some(path => !path)) { finish(); return () => {} }
  const duration = Math.min(680, 440 + Math.max(...paths.map(path => Math.hypot(path!.dx, path!.dy))) * .35)
  const animations: Animation[] = []
  const poseTimers: number[] = []
  let remaining = flight.cats.length
  paths.forEach(path => {
    if (!path) return
    const { sprite, start, end, dx, dy, index } = path
    const delay = index * 95
    for (const [at, pose] of [[.025, 2], [.12, 3], [.82, 4], [.98, 0]]) {
      poseTimers.push(window.setTimeout(() => {
        sprite.src = CAT_ART[flight.color][pose]
        sprite.dataset.pose = POSES[pose]
      }, delay + duration * at))
    }
    const arc = Math.min(76, 32 + Math.hypot(dx, dy) * .09)
    const direction = Math.sign(dx) || 1
    const scaleX = end.width / start.width, scaleY = end.height / start.height
    sprite.style.left = `${start.x - bounds.x}px`
    sprite.style.top = `${start.y - bounds.y}px`
    const frames: Keyframe[] = [
      { offset: 0, transform: 'translate(0, 0) scale(1)' },
      { offset: .08, transform: 'translate(0, 2px) scale(1.015, .98)' },
    ]
    for (let step = 1; step <= 40; step++) {
      const time = step / 40
      const progress = time * time * (3 - 2 * time)
      const lift = 4 * progress * (1 - progress)
      const x = dx * progress
      const y = 3 + (dy - 3) * progress - arc * lift
      const sx = (1 + (scaleX - 1) * progress) * (1.015 - .015 * progress - .025 * lift)
      const sy = (1 + (scaleY - 1) * progress) * (.98 + .02 * progress + .04 * lift)
      frames.push({ offset: .08 + time * .74,
        transform: `translate(${x}px, ${y}px) rotate(${direction * 5 * lift}deg) scale(${sx}, ${sy})` })
    }
    frames.push(
      { offset: .88, transform: `translate(${dx}px, ${dy}px) scale(${scaleX * 1.09}, ${scaleY * .91})` },
      { offset: .95, transform: `translate(${dx}px, ${dy}px) scale(${scaleX * .99}, ${scaleY * 1.02})` },
      { offset: 1, transform: `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})` },
    )
    const animation = sprite.animate(frames, { duration, delay, easing: 'linear', fill: 'both' })
    animation.onfinish = () => { if (--remaining === 0) finish() }
    animations.push(animation)
    // A tiny three-particle landing puff, anchored to the feet rather than the flight.
    const puff = root.querySelector<HTMLSpanElement>(`[data-landing="${index}"]`)
    if (puff) {
      puff.style.left = `${end.x - bounds.x + end.width / 2}px`
      puff.style.top = `${end.y - bounds.y + end.height * .92}px`
      puff.querySelectorAll('i').forEach((particle, particleIndex) => {
        const x = (particleIndex - 1) * 16
        const particleAnimation = particle.animate([
          { opacity: 0, transform: 'translate(0, 0) scale(.3)' },
          { offset: .2, opacity: .5 },
          { opacity: 0, transform: `translate(${x}px, ${-8 - (particleIndex % 2) * 6}px) scale(.8)` },
        ], { duration: 230, delay: delay + duration * .82, fill: 'both', easing: 'ease-out' })
        remaining++
        particleAnimation.onfinish = () => { if (--remaining === 0) finish() }
        animations.push(particleAnimation)
      })
    }
  })
  window.addEventListener('resize', finish)
  reduced.addEventListener('change', finish)
  const timer = window.setTimeout(finish, duration + (flight.cats.length - 1) * 95 + 240)
  return () => {
    animations.forEach(animation => { animation.onfinish = null; animation.cancel() })
    poseTimers.forEach(timer => window.clearTimeout(timer))
    window.clearTimeout(timer)
    window.removeEventListener('resize', finish)
    reduced.removeEventListener('change', finish)
  }
}
