import { useCallback, useEffect, useRef } from 'react'
import { easeInOut } from '../../lib/steps'
import { planePct } from './Diorama3D'
import { VIEW_H_FULL, VIEW_H_HALF } from './Court'
import { FIELD_H, FIELD_W } from './presets'

/**
 * Animation der Figuren direkt am DOM (ohne React-Render pro Frame).
 * Hält die Element-Register für 2D (SVG) und 3D (Aufsteller) und genau
 * eine laufende Frame-Schleife.
 *
 * Zeitbasis ist ausschließlich requestAnimationFrame + performance.now —
 * Tests frieren beides mit Playwrights page.clock ein und spulen exakt vor.
 */

export type Move = { id: string; from: { x: number; y: number }; to: { x: number; y: number } }

/** Bewegungen ohne nennenswerte Strecke weglassen. */
export function significantMoves(moves: Move[]): Move[] {
  return moves.filter((m) => Math.hypot(m.to.x - m.from.x, m.to.y - m.from.y) > 0.001)
}

/** Position einer Bewegung bei Fortschritt u ∈ [0,1] (mit Ease-in-out). */
export function lerpMove(m: Move, u: number): { x: number; y: number } {
  const e = easeInOut(u)
  return { x: m.from.x + (m.to.x - m.from.x) * e, y: m.from.y + (m.to.y - m.from.y) * e }
}

export function useTokenAnimation(getField: () => 'full' | 'half') {
  const rafRef = useRef<number | null>(null)
  const tokenEls = useRef(new Map<string, SVGGElement>())
  const token3dEls = useRef(new Map<string, { chip?: HTMLDivElement | null; shadow?: HTMLDivElement | null }>())
  const getFieldRef = useRef(getField)
  getFieldRef.current = getField

  const registerTokenEl = useCallback(
    (id: string) => (el: SVGGElement | null) => {
      if (el) tokenEls.current.set(id, el)
      else tokenEls.current.delete(id)
    },
    [],
  )

  const register3d = useCallback(
    (id: string, part: 'chip' | 'shadow') => (el: HTMLDivElement | null) => {
      const m = token3dEls.current
      const next = { ...m.get(id), [part]: el }
      if (!next.chip && !next.shadow) m.delete(id)
      else m.set(id, next)
    },
    [],
  )

  const setTokenTransform = useCallback((id: string, x: number, y: number) => {
    tokenEls.current
      .get(id)
      ?.setAttribute('transform', `translate(${(x * FIELD_W).toFixed(2)} ${(y * FIELD_H).toFixed(2)})`)
    const t3 = token3dEls.current.get(id)
    if (t3?.chip || t3?.shadow) {
      const vbH = getFieldRef.current() === 'half' ? VIEW_H_HALF : VIEW_H_FULL
      const { left, top } = planePct(x, y, vbH)
      for (const el of [t3.chip, t3.shadow]) {
        if (!el) continue
        el.style.left = left
        el.style.top = top
        el.style.transition = 'none'
      }
    }
  }, [])

  const cancel = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }, [])

  /** Zeitgesteuerte Schleife: onFrame(u) mit u ∈ [0,1], danach onDone. Bricht laufende ab. */
  const run = useCallback(
    (durationMs: number, onFrame: (u: number) => void, onDone: () => void) => {
      cancel()
      const t0 = performance.now()
      const frame = (now: number) => {
        const u = Math.min(1, (now - t0) / durationMs)
        onFrame(u)
        if (u < 1) {
          rafRef.current = requestAnimationFrame(frame)
        } else {
          rafRef.current = null
          onDone()
        }
      }
      rafRef.current = requestAnimationFrame(frame)
    },
    [cancel],
  )

  /** Figuren von A nach B gleiten lassen. */
  const glide = useCallback(
    (moves: Move[], durationMs: number, onDone: () => void) => {
      run(
        durationMs,
        (u) => {
          for (const m of moves) {
            const p = lerpMove(m, u)
            setTokenTransform(m.id, p.x, p.y)
          }
        },
        onDone,
      )
    },
    [run, setTokenTransform],
  )

  useEffect(() => cancel, [cancel])

  return { registerTokenEl, register3d, setTokenTransform, cancel, run, glide }
}
