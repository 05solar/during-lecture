// Campaign catalogue and visual direction. Every operation has a deterministic seed and loadout.
export type World = {
  name: string; subtitle: string; description: string; sky: string; ground: string; road: string;
  structure: string; trim: string; enemy: string; kind: 'coast' | 'canyon' | 'ice' | 'city' | 'factory' | 'deep' | 'orbit' | 'citadel'
}
export const WORLDS: World[] = [
  { name: '해안 전초선', subtitle: 'COASTLINE', description: '파도 위의 첫 교두보. 선택으로 화력을 만들고 전진하세요.', sky: '#c9e6e7', ground: '#64b2bd', road: '#e4ebe6', structure: '#eee8d8', trim: '#247e87', enemy: '#dd6b50', kind: 'coast' },
  { name: '붉은 협곡', subtitle: 'RED CANYON', description: '붉은 암벽 사이로 이어지는 수송로. 좁혀 오는 대열을 돌파하세요.', sky: '#ead9bd', ground: '#bd7956', road: '#eee0c3', structure: '#a55c43', trim: '#685349', enemy: '#c34335', kind: 'canyon' },
  { name: '서리 관문', subtitle: 'FROSTLINE', description: '빛을 머금은 빙하 지대. 더 큰 배수로 방어선을 깨뜨리세요.', sky: '#d9eaf0', ground: '#91bbd0', road: '#edf4f2', structure: '#b2dbe2', trim: '#3c719e', enemy: '#b65d70', kind: 'ice' },
  { name: '유리 도시', subtitle: 'GLASS DISTRICT', description: '버려진 고층도시의 연결로. 교차 대형을 읽고 안전한 경로를 고르세요.', sky: '#d6dce8', ground: '#8c9aad', road: '#e0e5eb', structure: '#a5b4c9', trim: '#535c87', enemy: '#bd6452', kind: 'city' },
  { name: '황혼 정제소', subtitle: 'AFTERGLOW', description: '멈추지 않는 생산 라인. 중장갑 편대가 진로를 막습니다.', sky: '#e8c6ac', ground: '#9f8274', road: '#e8dbca', structure: '#ad8770', trim: '#675e60', enemy: '#a64e3f', kind: 'factory' },
  { name: '심해 기지', subtitle: 'ABYSSAL', description: '깊은 바다의 외곽 방어선. 남은 내구도를 확인하고 충돌을 피하세요.', sky: '#a6c9d2', ground: '#386b7c', road: '#cadde0', structure: '#5e929d', trim: '#254955', enemy: '#d4875b', kind: 'deep' },
  { name: '궤도 정거장', subtitle: 'ORBITAL', description: '중력을 벗어난 공중 회랑. 거대한 화력을 모아 요격대를 넘어가세요.', sky: '#b9bdd8', ground: '#717b9f', road: '#e3e2ee', structure: '#b6adcf', trim: '#665c88', enemy: '#c36f83', kind: 'orbit' },
  { name: '새벽 요새', subtitle: 'DAYBREAK', description: '캠페인의 마지막 방어선. 모든 선택이 최후의 돌파를 만듭니다.', sky: '#e2e0cf', ground: '#829693', road: '#e9e8d9', structure: '#abb6aa', trim: '#596b68', enemy: '#aa6351', kind: 'citadel' },
]
export const MISSIONS_PER_WORLD = 15
export const CAMPAIGN_SIZE = WORLDS.length * MISSIONS_PER_WORLD
const TITLES = ['첫 교두보', '두 갈래 신호', '화력 증명', '측면 돌파', '교차 지점', '증폭 회랑', '장갑 편대', '경계선', '수송로 확보', '쌍방 공세', '정밀 선택', '방어선 붕괴', '최후의 회랑', '압도적 화력', '구역 수복']
const PATTERNS = ['분산 대형', '좌우 교차', '중앙 돌파', '양측 포위', '계단 대형']
export type Mission = {
  id: number; chapter: number; local: number; title: string; gateCount: number;
  spacing: number; startingGuns: bigint; speed: number; pattern: number; seed: number; boss: string;
}
export const MISSIONS: Mission[] = Array.from({ length: CAMPAIGN_SIZE }, (_, i) => {
  const chapter = Math.floor(i / MISSIONS_PER_WORLD), local = i % MISSIONS_PER_WORLD
  return { id: i + 1, chapter, local, title: TITLES[local], gateCount: 3 + Math.floor(local / 3) + Math.floor(chapter / 2),
    spacing: 34 - (local % 3) * 2, startingGuns: BigInt(3 + chapter * 3 + Math.floor(local / 5) * 2),
    speed: 9 + chapter * 0.35 + (local % 5) * 0.16, pattern: (local + chapter * 2) % PATTERNS.length,
    seed: (i + 1) * 7919 + chapter * 104729, boss: ['센티널', '불워크', '콜로서스'][Math.floor(local / 5)] }
})
export function getMission(id: number): Mission {
  if (!Number.isInteger(id) || id < 1 || id > CAMPAIGN_SIZE) throw new RangeError('Unknown campaign operation')
  return MISSIONS[id - 1]
}
export const missionCode = (mission: Mission) => `${String(mission.chapter + 1).padStart(2, '0')}-${String(mission.local + 1).padStart(2, '0')}`
export const missionDuration = (mission: Mission) => Math.ceil((mission.gateCount * mission.spacing + 88) / mission.speed)
export const missionPattern = (mission: Mission) => PATTERNS[mission.pattern]
export const missionDifficulty = (mission: Mission) => mission.local >= 10 ? '도전' : mission.local >= 5 ? '전술' : '기본'
