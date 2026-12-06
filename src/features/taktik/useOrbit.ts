import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

/**
 * Kamera des 3D-Dioramas: Ziehen dreht (rx = Neigung, rz = Drehung),
 * zwei Finger oder Mausrad zoomen. Reine Zustandslogik ohne Rendering.
 */

export type Orbit = { rx: number; rz: number; zoom: number }

export const ORBIT_HOME: Orbit = { rx: 52, rz: 0, zoom: 1 }
export const ZOOM_MIN = 0.6
export const ZOOM_MAX = 2.4
export const TILT_MIN = 8
export const TILT_MAX = 85

const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z))

/** Ein-Finger-Ziehen → neue Kameraposition (reine Funktion, testbar). */
export function orbitDrag(o: Orbit, dx: number, dy: number): Orbit {
  return {
    rx: Math.min(TILT_MAX, Math.max(TILT_MIN, o.rx - dy * 0.3)),
    rz: o.rz + dx * 0.4,
    zoom: o.zoom,
  }
}

/** Mausrad → Zoomfaktor. */
export function orbitWheel(o: Orbit, deltaY: number): Orbit {
  return { ...o, zoom: clampZoom(o.zoom * (deltaY > 0 ? 0.92 : 1.08)) }
}

/** Kneifen → Zoom relativ zum Start der Geste. */
export function orbitPinch(o: Orbit, startZoom: number, startDist: number, dist: number): Orbit {
  return { ...o, zoom: clampZoom((startZoom * dist) / startDist) }
}

export function useOrbit() {
  const [orbit, setOrbit] = useState<Orbit>(ORBIT_HOME)
  const orbitRef = useRef(orbit)
  orbitRef.current = orbit
  const ptrs = useRef(new Map<number, { x: number; y: number }>())
  const pinchStart = useRef<{ dist: number; zoom: number } | null>(null)
  const [el, setEl] = useState<HTMLDivElement | null>(null)

  // Wheel-Zoom nicht-passiv registrieren, sonst scrollt die Seite mit
  useEffect(() => {
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setOrbit((o) => orbitWheel(o, e.deltaY))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [el])

  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()]
      pinchStart.current = { dist: Math.hypot(b.x - a.x, b.y - a.y), zoom: orbitRef.current.zoom }
    }
  }, [])

  const onPointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = ptrs.current.get(e.pointerId)
    if (!prev) return
    const cur = { x: e.clientX, y: e.clientY }
    ptrs.current.set(e.pointerId, cur)
    const pinch = pinchStart.current
    if (ptrs.current.size === 2 && pinch) {
      const [a, b] = [...ptrs.current.values()]
      const dist = Math.hypot(b.x - a.x, b.y - a.y)
      setOrbit((o) => orbitPinch(o, pinch.zoom, pinch.dist, dist))
      return
    }
    setOrbit((o) => orbitDrag(o, cur.x - prev.x, cur.y - prev.y))
  }, [])

  const onPointerEnd = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    ptrs.current.delete(e.pointerId)
    if (ptrs.current.size < 2) pinchStart.current = null
  }, [])

  const reset = useCallback(() => setOrbit(ORBIT_HOME), [])

  return {
    orbit,
    reset,
    /** Läuft gerade eine Geste? (für Transition-Abschaltung beim Rendern) */
    isActive: () => ptrs.current.size > 0,
    /** Auf das Element setzen, das die Gesten empfängt. */
    targetRef: setEl,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
    },
  }
}
