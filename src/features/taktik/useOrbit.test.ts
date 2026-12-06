import { describe, expect, it } from 'vitest'
import { ORBIT_HOME, TILT_MAX, TILT_MIN, ZOOM_MAX, ZOOM_MIN, orbitDrag, orbitPinch, orbitWheel } from './useOrbit'

describe('Orbit-Kamera', () => {
  it('Ziehen: horizontal dreht, vertikal kippt', () => {
    expect(orbitDrag(ORBIT_HOME, 100, 60)).toEqual({ rx: 34, rz: 40, zoom: 1 })
  })
  it('Neigung bleibt zwischen Min und Max', () => {
    expect(orbitDrag(ORBIT_HOME, 0, -10_000).rx).toBe(TILT_MAX)
    expect(orbitDrag(ORBIT_HOME, 0, 10_000).rx).toBe(TILT_MIN)
  })
  it('Mausrad zoomt in festen Stufen und klemmt', () => {
    expect(orbitWheel(ORBIT_HOME, -1).zoom).toBeCloseTo(1.08)
    expect(orbitWheel(ORBIT_HOME, 1).zoom).toBeCloseTo(0.92)
    expect(orbitWheel({ ...ORBIT_HOME, zoom: ZOOM_MAX }, -1).zoom).toBe(ZOOM_MAX)
  })
  it('Kneifen skaliert relativ zum Gestenstart', () => {
    expect(orbitPinch(ORBIT_HOME, 1, 100, 150).zoom).toBeCloseTo(1.5)
    expect(orbitPinch(ORBIT_HOME, 1, 100, 10).zoom).toBe(ZOOM_MIN)
  })
})
