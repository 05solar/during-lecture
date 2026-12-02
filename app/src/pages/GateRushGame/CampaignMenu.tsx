// Campaign command room: world navigation, live preview, operation selection and briefing.
import type { ReactNode } from 'react'
import { WORLDS, MISSIONS, getMission, missionCode, missionDifficulty, missionDuration, missionPattern } from './campaign'
import { campaignTotals, isUnlocked, type Progress } from './progress'
import './CampaignMenu.css'

export function Stars({ value }: { value: number }) {
  return <span className="rush-stars" aria-label={`별 ${value}개`} role="img">{[1, 2, 3].map(n => <svg key={n} viewBox="0 0 20 20" aria-hidden="true" className={n <= value ? 'earned' : ''}><path d="m10 1.5 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.6-5 2.6.9-5.6-4-4 5.6-.8Z" /></svg>)}</span>
}
export default function CampaignMenu({ selected, progress, mode, preview, onSelect, onMode, onStart, onDialog }: {
  selected: number; progress: Progress; mode: 'campaign' | 'endless'; preview: ReactNode;
  onSelect: (id: number) => void; onMode: (mode: 'campaign' | 'endless') => void; onStart: () => void;
  onDialog: (dialog: 'settings' | 'help' | 'records') => void;
}) {
  const mission = getMission(selected), world = WORLDS[mission.chapter], total = campaignTotals(progress)
  const unlocked = isUnlocked(selected, progress), record = progress.records[String(selected)]
  return <div className="rush-menu">
    <header className="rush-menu__header">
      <div className="rush-brand"><svg viewBox="0 0 42 42" fill="none" aria-hidden="true"><path d="M6 33V9h12v24m6 0V9h12v24M3 33h36M11 17h2m-2 5h2m16-5h2m-2 5h2" stroke="currentColor" strokeWidth="3"/><path d="m16 27 5-5 5 5m-5-5v16" stroke="currentColor" strokeWidth="3"/></svg><div><h1>GATE RUSH<span>게이트 러시</span></h1><p>좋은 선택, 압도적인 화력.</p></div></div>
      <nav className="rush-menu__utilities" aria-label="게임 메뉴"><button onClick={() => onDialog('records')}>기록실</button><button onClick={() => onDialog('help')}>플레이 가이드</button><button onClick={() => onDialog('settings')}>설정</button></nav>
    </header>
    <div className="rush-menu__mode"><div role="group" aria-label="게임 모드"><button aria-pressed={mode === 'campaign'} onClick={() => onMode('campaign')}>캠페인 <span>120</span></button><button aria-pressed={mode === 'endless'} onClick={() => onMode('endless')}>무한 돌파</button></div><span className="rush-menu__total">작전 완료 <b>{total.cleared} / 120</b><span>별 <b>{total.stars} / 360</b></span></span></div>
    <div className="rush-command">
      <nav className="rush-worlds" aria-label="구역 선택"><div className="rush-section-label">OPERATION MAP <span>08 SECTORS</span></div>{WORLDS.map((w, index) => {
        const done = MISSIONS.filter(m => m.chapter === index && progress.records[String(m.id)]).length
        return <button key={w.kind} aria-current={mission.chapter === index ? 'true' : undefined} onClick={() => {
          const next = MISSIONS.find(m => m.chapter === index && isUnlocked(m.id, progress) && !progress.records[String(m.id)])
          onSelect(next?.id ?? index * 15 + 1)
        }}><span className="rush-worlds__number">{String(index + 1).padStart(2, '0')}</span><span><strong>{w.name}</strong><small>{w.subtitle}</small></span><span className="rush-worlds__progress">{done}<small>/15</small></span></button>
      })}<p>모든 구역의 첫 작전은 열려 있습니다.<br />클리어하면 다음 작전이 열립니다.</p></nav>
      <section className="rush-operations" aria-label="작전 지도와 스테이지">
        <div className="rush-preview">{preview}<div className="rush-preview__caption"><span>SECTOR {String(mission.chapter + 1).padStart(2, '0')} / {world.subtitle}</span><h2>{world.name}</h2><p>{world.description}</p></div><span className="rush-preview__badge">3D LIVE PREVIEW</span></div>
        {mode === 'campaign' ? <><div className="rush-operations__heading"><h3>작전 선택</h3><span>구역 {mission.chapter + 1} · 15개 작전</span></div><div className="rush-missions" role="group" aria-label="스테이지 선택">{MISSIONS.filter(m => m.chapter === mission.chapter).map(m => {
          const open = isUnlocked(m.id, progress), result = progress.records[String(m.id)]
          return <button key={m.id} className={open ? '' : 'is-locked'} aria-pressed={selected === m.id} aria-label={`${missionCode(m)} ${m.title}${open ? result ? ` 별 ${result.stars}개` : '' : ' 잠김'}`} onClick={() => onSelect(m.id)}><span>{String(m.local + 1).padStart(2, '0')}{!open && <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6 9V6a4 4 0 0 1 8 0v3M4 9h12v9H4zM10 12v3"/></svg>}</span><small>{m.title}</small><Stars value={result?.stars ?? 0}/></button>
        })}</div></> : <div className="rush-endless"><span className="rush-section-label">ENDLESS EXPEDITION</span><h3>얼마나 멀리 갈 수 있을까요?</h3><p>3정의 총으로 출발해, 끝없이 이어지는 게이트와 수문장에 도전하세요. 스테이지가 올라갈수록 게이트와 배율이 커집니다.</p><div><span>총 개수 제한 없음</span><span>자동 전진 · 자동 사격</span><span>최고 점수에 도전</span></div></div>}
      </section>
      <aside className="rush-brief" aria-label="작전 정보"><span className="rush-section-label">{mode === 'campaign' ? `OPERATION ${missionCode(mission)}` : 'ENDLESS MODE'}</span><h2>{mode === 'campaign' ? mission.title : '무한 돌파'}</h2><span className="rush-brief__difficulty">{mode === 'campaign' ? `${missionDifficulty(mission)} · ${missionPattern(mission)}` : '끝없는 화력 성장'}</span>
        <dl><div><dt>출발 화력</dt><dd>{mode === 'campaign' ? String(mission.startingGuns) : '3'}<small>정</small></dd></div><div><dt>게이트</dt><dd>{mode === 'campaign' ? mission.gateCount : '무한'}<small>{mode === 'campaign' ? '쌍' : ''}</small></dd></div><div><dt>예상 시간</dt><dd>{mode === 'campaign' ? `약 ${missionDuration(mission)}초` : '제한 없음'}</dd></div><div><dt>수문장</dt><dd>{mode === 'campaign' ? mission.boss : '연속 출현'}</dd></div></dl>
        {mode === 'campaign' && <div className="rush-objectives"><h3>별 획득 조건</h3><p><Stars value={1}/>목표 지점 도달</p><p><Stars value={1}/>수문장 격파</p><p><Stars value={1}/>충돌 없이 돌파</p></div>}
        {record && mode === 'campaign' && <div className="rush-best"><span>이 작전의 최고 기록</span><strong>{record.score.toLocaleString()} <small>점</small></strong><Stars value={record.stars}/></div>}
        <div className="rush-launch"><span className="rush-launch__mobile">{mode === 'campaign' ? `${missionCode(mission)} · ${mission.title}` : '무한 돌파'}</span><p>{mode === 'endless' ? '선택한 구역의 배경에서 출발합니다.' : unlocked ? '좌우 이동만 조작하세요. 전진과 사격은 자동입니다.' : `${missionCode(getMission(selected - 1))} 작전을 클리어하면 열립니다.`}</p><button className="gate-rush__primary" disabled={mode === 'campaign' && !unlocked} onClick={onStart}>{mode === 'campaign' ? unlocked ? record ? '다시 출격' : '작전 시작' : '아직 잠긴 작전' : '무한 돌파 시작'}<span aria-hidden="true">↗</span></button></div>
      </aside>
    </div>
    <footer className="rush-menu__footer"><span>진행 상황과 설정은 이 브라우저에 자동 저장됩니다.</span><button onClick={() => { onMode('campaign'); onSelect(progress.selected) }}>이어서 선택 · {missionCode(getMission(progress.selected))}</button></footer>
  </div>
}
