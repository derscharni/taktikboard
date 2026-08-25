import type { BoardToken, StepPositions } from '../../lib/types'
import { FIELD_H, FIELD_W } from './presets'

/**
 * Zug-Assistent: schlägt den nächsten Schritt eines Spielzugs vor.
 * Regelbasierte Handball-Logik — Pass auf eine Anspielstation, Zug zum Tor,
 * Kreuzen dahinter, Abwehr verschiebt zur Ballseite. Bewusst deterministisch
 * pro Variante (variant zählt hoch), damit "Anders vorschlagen" rotiert.
 */

export interface StepSuggestion {
  positions: StepPositions
  text: string
}

const mx = (m: number) => m / FIELD_W
const my = (m: number) => m / FIELD_H

function clampPos(p: { x: number; y: number }, field: 'full' | 'half') {
  const maxY = field === 'half' ? (FIELD_H / 2 - 0.6) / FIELD_H : 0.985
  return {
    x: Math.min(0.985, Math.max(0.015, p.x)),
    y: Math.min(maxY, Math.max(0.015, p.y)),
  }
}

/** Abstand zweier normierter Punkte in Metern. */
function distM(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot((a.x - b.x) * FIELD_W, (a.y - b.y) * FIELD_H)
}

export function suggestNextStep(
  tokens: BoardToken[],
  cur: StepPositions,
  field: 'full' | 'half',
  variant = 0,
): StepSuggestion | null {
  const own = tokens.filter((t) => t.kind === 'own' && t.label !== 'TW' && cur[t.id])
  if (own.length < 2) return null
  const ball = tokens.find((t) => t.kind === 'ball' && cur[t.id])

  // Ballführerin: am nächsten am Ball — ohne Ball die zentralste Spielerin
  const carrier = ball
    ? [...own].sort((a, b) => distM(cur[a.id], cur[ball.id]) - distM(cur[b.id], cur[ball.id]))[0]
    : [...own].sort((a, b) => Math.abs(cur[a.id].x - 0.5) - Math.abs(cur[b.id].x - 0.5))[0]

  // Anspielstationen: 1,5–12 m entfernt, nächste zuerst; variant rotiert durch die Top 3
  const receivers = own
    .filter((t) => t.id !== carrier.id)
    .map((t) => ({ t, d: distM(cur[t.id], cur[carrier.id]) }))
    .filter((r) => r.d >= 1.5 && r.d <= 12)
    .sort((a, b) => a.d - b.d)
  if (receivers.length === 0) return null
  const receiver = receivers[variant % Math.min(3, receivers.length)].t

  const c = cur[carrier.id]
  const r = cur[receiver.id]
  const dir = Math.sign(r.x - c.x) || 1
  const next: StepPositions = { ...cur }

  // Empfängerin zieht mit Tempo zum Tor (Tor liegt oben, y wird kleiner)
  next[receiver.id] = clampPos({ x: r.x + dir * mx(0.4), y: r.y - my(1.4) }, field)
  // Ballführerin passt und kreuzt dahinter
  next[carrier.id] = clampPos({ x: c.x + (r.x - c.x) * 0.65, y: c.y - my(0.6) }, field)
  // Ball wandert zur Empfängerin
  if (ball) {
    next[ball.id] = clampPos(
      { x: next[receiver.id].x + dir * mx(0.3), y: next[receiver.id].y + my(0.5) },
      field,
    )
  }

  // Abwehr: die zwei nächsten an der Empfängerin rücken raus bzw. schieben nach
  tokens
    .filter((t) => t.kind === 'opp' && t.label !== 'T' && cur[t.id])
    .map((t) => ({ t, d: distM(cur[t.id], r) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 2)
    .forEach(({ t }, i) => {
      const o = cur[t.id]
      next[t.id] = clampPos(
        {
          x: o.x + (next[receiver.id].x - o.x) * (i === 0 ? 0.45 : 0.25),
          y: o.y + my(i === 0 ? 0.5 : 0.2),
        },
        field,
      )
    })

  const cn = carrier.label ?? 'die Ballführerin'
  const rn = receiver.label ?? 'die Mitspielerin'
  const text = ball
    ? `${cn} passt auf ${rn} — ${rn} zieht zum Tor, ${cn} kreuzt hinterher, die Abwehr verschiebt zur Ballseite.`
    : `${cn} und ${rn} kreuzen — ${rn} zieht zum Tor, die Abwehr verschiebt mit.`
  return { positions: next, text }
}
