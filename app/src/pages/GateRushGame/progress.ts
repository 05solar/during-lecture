// Validated, versioned campaign records. Storage is optional and never gates gameplay.
import { CAMPAIGN_SIZE, MISSIONS_PER_WORLD, getMission } from './campaign'
export type MissionRecord = { stars: number; score: number; seconds: number; peak: string }
export type Settings = { sound: boolean; volume: number; quality: 'auto' | 'low' | 'high' }
export type Progress = { version: 1; selected: number; records: Record<string, MissionRecord>; settings: Settings }
export const CAMPAIGN_KEY = 'minigame-arcade:gaterush:campaign:v1'
export const freshProgress = (): Progress => ({ version: 1, selected: 1, records: {}, settings: { sound: false, volume: 0.4, quality: 'auto' } })
export function restoreProgress(raw: string | null): Progress {
  const next = freshProgress()
  try {
    const value = JSON.parse(raw ?? 'null')
    if (!value || value.version !== 1 || typeof value !== 'object') return next
    if (Number.isInteger(value.selected) && value.selected >= 1 && value.selected <= CAMPAIGN_SIZE) next.selected = value.selected
    if (value.records && typeof value.records === 'object' && !Array.isArray(value.records)) {
      for (const [id, record] of Object.entries(value.records)) {
        const r = record as MissionRecord
        if (!/^\d+$/.test(id) || +id < 1 || +id > CAMPAIGN_SIZE || !r || typeof r !== 'object') continue
        if (Number.isInteger(r.stars) && r.stars >= 1 && r.stars <= 3 && Number.isSafeInteger(r.score) && r.score >= 0 &&
          Number.isFinite(r.seconds) && r.seconds > 0 && r.seconds < 36000 && typeof r.peak === 'string' && /^\d{1,1000}$/.test(r.peak)) {
          next.records[String(+id)] = { stars: r.stars, score: r.score, seconds: r.seconds, peak: r.peak }
        }
      }
    }
    const settings = value.settings
    if (settings && typeof settings === 'object') {
      if (typeof settings.sound === 'boolean') next.settings.sound = settings.sound
      if (typeof settings.volume === 'number' && Number.isFinite(settings.volume)) next.settings.volume = Math.max(0, Math.min(1, settings.volume))
      if (['auto', 'low', 'high'].includes(settings.quality)) next.settings.quality = settings.quality
    }
    return next
  } catch { return next }
}
export function loadProgress(): Progress { try { return restoreProgress(localStorage.getItem(CAMPAIGN_KEY)) } catch { return freshProgress() } }
export function saveProgress(progress: Progress): void { try { localStorage.setItem(CAMPAIGN_KEY, JSON.stringify(progress)) } catch { /* Full/disabled storage: retain this session in memory. */ } }
export function isUnlocked(id: number, progress: Progress): boolean {
  return Number.isInteger(id) && id >= 1 && id <= CAMPAIGN_SIZE && ((id - 1) % MISSIONS_PER_WORLD === 0 || !!progress.records[String(id - 1)] || !!progress.records[String(id)])
}
export function recordMission(progress: Progress, id: number, result: MissionRecord): Progress {
  getMission(id)
  const previous = progress.records[String(id)]
  const record = previous ? { stars: Math.max(previous.stars, result.stars), score: Math.max(previous.score, result.score),
    seconds: Math.min(previous.seconds, result.seconds), peak: (BigInt(previous.peak) > BigInt(result.peak) ? previous.peak : result.peak) } : result
  return { ...progress, selected: Math.min(CAMPAIGN_SIZE, id + 1), records: { ...progress.records, [id]: record } }
}
export const starRating = (bosses: number, collisions: number) => 1 + Number(bosses > 0) + Number(collisions === 0)
export const campaignTotals = (progress: Progress) => ({
  cleared: Object.keys(progress.records).length,
  stars: Object.values(progress.records).reduce((sum, r) => sum + r.stars, 0),
  score: Object.values(progress.records).reduce((sum, r) => sum + r.score, 0),
})
