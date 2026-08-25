import { describe, expect, it } from 'vitest'
import { suggestNextStep } from './assistent'
import type { BoardToken, StepPositions } from '../../lib/types'

const tokens: BoardToken[] = [
  { id: 'rm', kind: 'own', label: 'RM', x: 0.5, y: 0.35 },
  { id: 'rl', kind: 'own', label: 'RL', x: 0.35, y: 0.33 },
  { id: 'tw', kind: 'own', label: 'TW', x: 0.5, y: 0.46 },
  { id: 'ball', kind: 'ball', x: 0.5, y: 0.34 },
  { id: 'o1', kind: 'opp', label: '3', x: 0.45, y: 0.16 },
  { id: 'o2', kind: 'opp', label: '4', x: 0.55, y: 0.16 },
]
const cur: StepPositions = Object.fromEntries(tokens.map((t) => [t.id, { x: t.x, y: t.y }]))

describe('suggestNextStep', () => {
  it('schlägt Pass, Zug zum Tor und Abwehrverschiebung vor', () => {
    const s = suggestNextStep(tokens, cur, 'half')
    expect(s).not.toBeNull()
    // Empfängerin (RL, nächste Station) zieht Richtung Tor
    expect(s!.positions.rl.y).toBeLessThan(cur.rl.y)
    // Ball landet in der Nähe der Empfängerin
    const dx = (s!.positions.ball.x - s!.positions.rl.x) * 20
    const dy = (s!.positions.ball.y - s!.positions.rl.y) * 40
    expect(Math.hypot(dx, dy)).toBeLessThan(1.5)
    // Abwehr bewegt sich
    expect(s!.positions.o1).not.toEqual(cur.o1)
    // Text nennt beide Beteiligten
    expect(s!.text).toContain('RM')
    expect(s!.text).toContain('RL')
  })

  it('bleibt im Halbfeld', () => {
    const s = suggestNextStep(tokens, cur, 'half')!
    for (const p of Object.values(s.positions)) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(1)
      expect(p.y).toBeLessThanOrEqual(0.5)
    }
  })

  it('liefert null ohne zweite Feldspielerin', () => {
    const few = tokens.filter((t) => t.id === 'rm' || t.id === 'tw')
    const curFew: StepPositions = { rm: { x: 0.5, y: 0.35 }, tw: { x: 0.5, y: 0.46 } }
    expect(suggestNextStep(few, curFew, 'half')).toBeNull()
  })

  it('rotiert mit variant durch die Anspielstationen', () => {
    const three: BoardToken[] = [
      ...tokens,
      { id: 'rr', kind: 'own', label: 'RR', x: 0.65, y: 0.33 },
    ]
    const cur3: StepPositions = { ...cur, rr: { x: 0.65, y: 0.33 } }
    const a = suggestNextStep(three, cur3, 'half', 0)!
    const b = suggestNextStep(three, cur3, 'half', 1)!
    expect(a.text).not.toEqual(b.text)
  })
})
