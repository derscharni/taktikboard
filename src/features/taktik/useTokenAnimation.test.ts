import { describe, expect, it } from 'vitest'
import { lerpMove, significantMoves } from './useTokenAnimation'

const m = { id: 'a', from: { x: 0, y: 0 }, to: { x: 1, y: 0.5 } }

describe('Figuren-Animation', () => {
  it('Start, Mitte und Ende der Bewegung', () => {
    expect(lerpMove(m, 0)).toEqual({ x: 0, y: 0 })
    expect(lerpMove(m, 0.5)).toEqual({ x: 0.5, y: 0.25 })
    expect(lerpMove(m, 1)).toEqual({ x: 1, y: 0.5 })
  })
  it('ignoriert Mini-Bewegungen', () => {
    const still = { id: 'b', from: { x: 0.3, y: 0.3 }, to: { x: 0.3005, y: 0.3 } }
    expect(significantMoves([m, still]).map((x) => x.id)).toEqual(['a'])
  })
})
