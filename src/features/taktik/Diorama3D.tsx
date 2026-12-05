import type { CSSProperties, ReactNode } from 'react'
import type { TacticsBoard } from '../../lib/types'
import { MatGlyph, VIEW_H_FULL, VIEW_H_HALF, VIEW_PAD_X, VIEW_PAD_Y, VIEW_W } from './Court'
import { FIELD_H, FIELD_W } from './presets'

/** 3D-Diorama: Feld-Sockel und aufrechte Figuren (reines CSS-3D, kein WebGL). */

/* ---------- 3D-Aufsteller: Figuren & Material stehen im Diorama aufrecht ---------- */

/** Normierte Position → Prozent auf der Feld-Ebene (inkl. ViewBox-Rand). */
export function planePct(x: number, y: number, vbH: number): { left: string; top: string } {
  return {
    left: `${(((x * FIELD_W + VIEW_PAD_X) / VIEW_W) * 100).toFixed(3)}%`,
    top: `${(((y * FIELD_H + VIEW_PAD_Y) / vbH) * 100).toFixed(3)}%`,
  }
}

function Standee({
  left,
  top,
  size,
  rx,
  rz,
  animate,
  chipRef,
  shadowRef,
  shadowScale = 0.92,
  lift = 0,
  tilt = 0,
  height,
  children,
}: {
  left: string
  top: string
  size: number
  rx: number
  rz: number
  animate: boolean
  chipRef?: (el: HTMLDivElement | null) => void
  shadowRef?: (el: HTMLDivElement | null) => void
  /** Schattenbreite relativ zur Figurbreite. */
  shadowScale?: number
  /** Schwebehöhe über dem Boden (px auf der Ebene). */
  lift?: number
  /** Rest-Neigung: 0 = exakt zur Kamera, >0 lässt etwas Draufsicht zu (wirkt plastischer). */
  tilt?: number
  /** Höhe des Aufstellers (Standard: quadratisch = size). */
  height?: number
  children: ReactNode
}) {
  const transition = animate ? 'transform 320ms ease, left 320ms ease, top 320ms ease' : undefined
  return (
    <>
      {/* Bodenschatten bleibt flach auf der Ebene liegen */}
      <div
        ref={shadowRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          left,
          top,
          width: size * shadowScale,
          height: size * 0.3,
          transform: 'translate(-50%, -50%)',
          borderRadius: '50%',
          background: `radial-gradient(closest-side, rgba(6,9,14,${lift > 0 ? 0.34 : 0.42}), rgba(6,9,14,0) 78%)`,
          transition,
        }}
      />
      {/* Figur: Gegenrotation zur Feldneigung, schwebt leicht über der Ebene */}
      <div
        ref={chipRef}
        style={{
          position: 'absolute',
          left,
          top,
          width: size,
          height: height ?? size,
          transformOrigin: '50% 100%',
          transform: `translate(-50%, -100%) translateZ(${lift}px) rotateZ(${-rz}deg) rotateX(${-(rx - tilt)}deg)`,
          transition,
        }}
      >
        {children}
      </div>
    </>
  )
}

/** Diorama-Sockel: gibt der Feld-Ebene sichtbare Dicke (4 Seitenwände + Bodenschatten). */
export function Slab({ w, h, t, court }: { w: number; h: number; t: number; court: string }) {
  const side = (extra: CSSProperties, shade: number): CSSProperties => ({
    position: 'absolute',
    background: `color-mix(in srgb, ${court} ${shade}%, #0a0d13)`,
    boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.18)',
    ...extra,
  })
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
      {/* weicher Schlagschatten unter dem Sockel */}
      <div
        style={{
          position: 'absolute',
          inset: '-5%',
          transform: `translateZ(${-t - 1}px)`,
          background: 'radial-gradient(closest-side, rgba(0,0,0,0.5), rgba(0,0,0,0) 82%)',
        }}
      />
      {/* Nord / Süd / West / Ost — Wände klappen von der Kante nach unten */}
      <div style={side({ left: 0, top: 0, width: w, height: t, transformOrigin: '50% 0', transform: 'rotateX(-90deg)' }, 52)} />
      <div style={side({ left: 0, top: '100%', width: w, height: t, transformOrigin: '50% 0', transform: 'rotateX(-90deg)' }, 34)} />
      <div style={side({ left: 0, top: 0, width: t, height: h, transformOrigin: '0 50%', transform: 'rotateY(90deg)' }, 46)} />
      <div style={side({ left: '100%', top: 0, width: t, height: h, transformOrigin: '0 50%', transform: 'rotateY(90deg)' }, 28)} />
    </div>
  )
}

export function Layer3D({
  tokens,
  materials,
  field,
  rx,
  rz,
  animate,
  chipPx,
  ballPx,
  register,
}: {
  tokens: TacticsBoard['tokens']
  materials: TacticsBoard['materials']
  field: 'full' | 'half'
  rx: number
  rz: number
  animate: boolean
  chipPx: number
  ballPx: number
  register: (id: string, part: 'chip' | 'shadow') => (el: HTMLDivElement | null) => void
}) {
  const vbH = field === 'half' ? VIEW_H_HALF : VIEW_H_FULL
  const border = Math.max(2, chipPx * 0.085)
  const matPx = chipPx * 1.15
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
      style={{ transformStyle: 'preserve-3d' }}
    >
      {materials.map((m) => {
        const p = planePct(m.x, m.y, vbH)
        return (
          <Standee key={m.id} {...p} size={matPx} rx={rx} rz={rz} animate={animate} shadowScale={0.72} tilt={4}>
            <svg
              viewBox="-2 -2 4 4"
              width={matPx}
              height={matPx}
              style={{ display: 'block', filter: 'drop-shadow(0 1.5px 1.5px rgba(6,9,14,0.35))' }}
            >
              <MatGlyph kind={m.kind} />
            </svg>
          </Standee>
        )
      })}
      {tokens.map((t) => {
        const isBall = t.kind === 'ball'
        const isOpp = t.kind === 'opp'
        const p = planePct(t.x, t.y, vbH)
        if (isBall) {
          const size = ballPx
          return (
            <Standee
              key={t.id}
              {...p}
              size={size}
              rx={rx}
              rz={rz}
              animate={animate}
              lift={size * 0.22}
              shadowScale={0.8}
              chipRef={register(t.id, 'chip')}
              shadowRef={register(t.id, 'shadow')}
            >
              <div
                style={{
                  width: size,
                  height: size,
                  borderRadius: '50%',
                  backgroundColor: 'var(--club-acc)',
                  backgroundImage:
                    'radial-gradient(circle at 33% 28%, #ffe9a3 0%, var(--club-acc) 52%, color-mix(in srgb, var(--club-acc) 55%, #6b4d00) 100%)',
                  border: `1px solid color-mix(in srgb, var(--club-acc-ink) 45%, transparent)`,
                  boxShadow: '0 2px 6px rgba(6,9,14,0.45)',
                }}
              />
            </Standee>
          )
        }
        // Map-Pin: runder Kopf mit Kürzel, Spitze zeigt auf die Position
        const size = chipPx
        const tail = size * 0.34
        const pinH = size + tail
        const tailColor = isOpp ? '#272c35' : 'var(--club-700)'
        return (
          <Standee
            key={t.id}
            {...p}
            size={size}
            height={pinH}
            rx={rx}
            rz={rz}
            animate={animate}
            lift={size * 0.12}
            shadowScale={0.55}
            chipRef={register(t.id, 'chip')}
            shadowRef={register(t.id, 'shadow')}
          >
            <div style={{ position: 'relative', width: size, height: pinH }}>
              {/* Spitze */}
              <div
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: size * 0.82,
                  transform: 'translateX(-50%)',
                  width: 0,
                  height: 0,
                  borderLeft: `${size * 0.18}px solid transparent`,
                  borderRight: `${size * 0.18}px solid transparent`,
                  borderTop: `${tail + size * 0.18}px solid ${tailColor}`,
                  filter: 'drop-shadow(0 1.5px 2px rgba(6,9,14,0.35))',
                }}
              />
              {/* Kopf */}
              <div
                style={{
                  position: 'absolute',
                  inset: `0 0 auto 0`,
                  height: size,
                  borderRadius: '50%',
                  display: 'grid',
                  placeItems: 'center',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 800,
                  fontSize: size * 0.36,
                  lineHeight: 1,
                  ...(isOpp
                    ? {
                        backgroundColor: '#272c35',
                        backgroundImage:
                          'radial-gradient(circle at 34% 26%, #3a4150 0%, #272c35 58%, #171b22 100%)',
                        border: `${border * 0.75}px solid rgba(255,255,255,0.65)`,
                        color: '#f0f2f5',
                        boxShadow:
                          'inset 0 1.5px 2px rgba(255,255,255,0.22), inset 0 -2px 4px rgba(0,0,0,0.5), 0 2.5px 8px rgba(6,9,14,0.45)',
                      }
                    : {
                        backgroundColor: '#f6f8fc',
                        backgroundImage:
                          'radial-gradient(circle at 34% 26%, #ffffff 0%, #f6f8fc 58%, #d9dfeb 100%)',
                        border: `${border}px solid var(--club-700)`,
                        color: 'var(--club-700)',
                        boxShadow:
                          'inset 0 1.5px 2px rgba(255,255,255,0.9), inset 0 -2.5px 5px rgba(20,40,80,0.28), 0 2.5px 8px rgba(6,9,14,0.45)',
                      }),
                }}
              >
                {t.label}
              </div>
            </div>
          </Standee>
        )
      })}
    </div>
  )
}
