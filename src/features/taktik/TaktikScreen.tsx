import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, uid } from '../../lib/db'
import type { FieldColors, MaterialKind, StepPositions, TacticsBoard } from '../../lib/types'
import { DEFAULT_FIELD_COLORS } from '../../lib/types'
import { Button, Segmented, Sheet } from '../../components/ui'
import Court, {
  MatGlyph,
  VIEW_H_FULL,
  VIEW_H_HALF,
  VIEW_W,
} from './Court'
import type { CourtArrow } from './Court'
import {
  FIELD_H,
  MATERIAL_KINDS,
  MATERIAL_LABEL,
  PRESETS,
  buildPresetBoard,
  makeNewBoard,
  oppDefenseTokens,
} from './presets'
import type { NewBoardKind } from './presets'
import { buildLibraryBoard } from './library'
import { suggestNextStep } from './assistent'
import {
  boardFromFile,
  boardFromLocationHash,
  boardToPngBlob,
  boardToShareUrl,
  clearShareHash,
  downloadBoardFile,
} from '../../lib/share'
import type { LibraryEntry } from './library'
import {
  ensureSteps,
  positionInStep,
  positionsAtProgress,
  stepArrows,
} from '../../lib/steps'
import { clampNorm, svgPointNorm, useBoardDrag } from './useBoardDrag'
import BoardsSheet from './BoardsSheet'
import { Layer3D, Slab } from './Diorama3D'
import { useOrbit } from './useOrbit'
import { significantMoves, useTokenAnimation } from './useTokenAnimation'
import { FieldColorsSheet, LibrarySheet, NewBoardSheet, PlannerSheet } from './sheets'
import {
  Chip,
  IC_BOOK,
  IC_BOOKMARK,
  IC_CHECK,
  IC_CHEV,
  IC_CLOSE,
  IC_CUBE,
  IC_EXPAND,
  IC_PALETTE,
  IC_PLAY,
  IC_PLUS,
  IC_SHARE,
  IC_SHIELD,
  IC_SPARK,
  IC_STOP,
  IC_TOOLS,
  IC_TRASH,
  Icon,
} from './icons'

/**
 * Taktik-Board: Spielzüge als Schrittfolge aufbauen (Schritt 1, 2, 3 …),
 * die Bewegung dazwischen ergänzt das Board beim Abspielen automatisch.
 * Dazu: 3D-Diorama-Ansicht zum Schwenken, einstellbare Feldfarben,
 * Trainingsmaterial und gespeicherte Züge mit Tags.
 */

const HINT_DEFAULT =
  'Stell die Figuren für Schritt 1 auf. „+“ legt den nächsten Schritt an, ✨ lässt den Assistenten einen vorschlagen. Alles speichert automatisch.'
const HINT_3D =
  'Diorama: Ziehen dreht rundherum, Kneifen oder Scrollen zoomt. Abspielen unten — bearbeitet wird in der 2D-Ansicht.'

/** Dauer eines Schritt-Übergangs beim Abspielen (ms). */
const SEGMENT_MS = 1400

/* ---------- Hauptscreen ---------- */

export default function TaktikScreen() {
  const [board, setBoard] = useState<TacticsBoard | null>(null)
  const boardRef = useRef<TacticsBoard | null>(null)
  boardRef.current = board

  const settings = useLiveQuery(() => db.settings.get('app'), [])
  const fieldColors: FieldColors = settings?.fieldColors ?? DEFAULT_FIELD_COLORS

  const [curStep, setCurStep] = useState(0)
  const curStepRef = useRef(0)
  curStepRef.current = curStep

  const [playing, setPlaying] = useState(false)
  const [stepMode, setStepMode] = useState(0) // reduzierte Bewegung: manueller Fortschritt
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [toolsOpen, setToolsOpen] = useState(false)
  const [ghost, setGhostState] = useState<{ kind: MaterialKind; x: number; y: number } | null>(null)
  const [sheetView, setSheetView] = useState<'boards' | 'new' | 'assistent' | 'farben' | 'bibliothek' | 'teilen' | null>(null)
  const [suggest, setSuggest] = useState<{ text: string; stepIdx: number | null } | null>(null)
  const suggestCountRef = useRef(0)
  const [saveState, setSaveState] = useState<'saving' | 'saved'>('saved')
  const [shareMsg, setShareMsg] = useState<string | null>(null)
  const [shareBusy, setShareBusy] = useState(false)
  const [importOffer, setImportOffer] = useState<TacticsBoard | null>(null)
  const importFileRef = useRef<HTMLInputElement>(null)
  const [presetDesc, setPresetDesc] = useState<string | null>(null)
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [present, setPresent] = useState(false)
  const [popover, setPopover] = useState<{
    kind: 'token' | 'material'
    id: string
    title: string
    x: number
    y: number
    below: boolean
  } | null>(null)

  /* ---- 3D-Diorama ---- */
  const [view3d, setView3d] = useState(false)
  const { orbit, reset: resetOrbit, isActive: orbitIsActive, targetRef: orbitTargetRef, handlers: orbitHandlers } =
    useOrbit()

  // In 3D scrollt die Seite nicht mit — Drehen/Zoomen soll die einzige Geste sein
  useEffect(() => {
    const scroller = document.getElementById('app-scroll')
    if (!scroller) return
    if (view3d) {
      const prev = scroller.style.overflow
      scroller.style.overflow = 'hidden'
      scroller.style.overscrollBehavior = 'none'
      return () => {
        scroller.style.overflow = prev
        scroller.style.overscrollBehavior = ''
      }
    }
  }, [view3d])

  const svgRef = useRef<SVGSVGElement | null>(null)
  const {
    registerTokenEl,
    register3d,
    setTokenTransform,
    cancel: cancelAnim,
    run: runAnim,
    glide,
  } = useTokenAnimation(() => boardRef.current?.field ?? 'half')

  /* Board-Kachel messen, damit die 3D-Ebene exakt das ViewBox-Seitenverhältnis bekommt */
  const [boardBox, setBoardBox] = useState<HTMLDivElement | null>(null)
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    if (!boardBox) return
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect
      setBoxSize((s) => (s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }))
    })
    ro.observe(boardBox)
    return () => ro.disconnect()
  }, [boardBox])

  const skipPersistRef = useRef(true)
  const pendingPersistRef = useRef(false)
  const ghostRef = useRef<typeof ghost>(null)
  const matDragRef = useRef<{
    kind: MaterialKind
    pointerId: number
    startClientX: number
    startClientY: number
    moved: boolean
  } | null>(null)

  const reducedMotion = useMemo(
    () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )

  /* ---- Laden & Persistenz (debounced ~400 ms) ---- */

  useEffect(() => {
    let alive = true
    void (async () => {
      const latest = await db.boards.orderBy('updatedAt').reverse().limit(1).toArray()
      if (!alive) return
      let b = latest[0]
      if (!b) {
        b = buildPresetBoard(PRESETS[0])
        await db.boards.put(b)
        if (!alive) return
        setPresetDesc(PRESETS[0].description)
      }
      skipPersistRef.current = true
      setBoard(ensureSteps(b))
      setCurStep(0)
      // Per Link geteilten Zug erkennen (…#zug=…)
      const shared = await boardFromLocationHash()
      if (alive && shared) setImportOffer(shared)
    })()
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!board) return
    if (skipPersistRef.current) {
      skipPersistRef.current = false
      return
    }
    pendingPersistRef.current = true
    setSaveState('saving')
    const timer = window.setTimeout(() => {
      pendingPersistRef.current = false
      void db.boards
        .put({ ...board, updatedAt: new Date().toISOString() })
        .then(() => setSaveState('saved'))
    }, 400)
    return () => window.clearTimeout(timer)
  }, [board])

  useEffect(
    () => () => {
      if (pendingPersistRef.current && boardRef.current) {
        void db.boards.put({ ...boardRef.current, updatedAt: new Date().toISOString() })
      }
    },
    [],
  )

  const stopPlay = useCallback(() => {
    cancelAnim()
    setPlaying(false)
  }, [cancelAnim])

  /* ---- Schritte ---- */

  const steps = board?.steps ?? []

  /** Dauer der animierten Schritt-Navigation (ms). */
  const STEP_NAV_MS = 450

  /**
   * Board-Zustand auf Schritt k stellen. Standard: Figuren gleiten animiert
   * an ihre neuen Positionen (statt zu springen); animate=false springt sofort
   * (Abspiel-Start/-Ende, reduzierte Bewegung).
   */
  const applyStep = useCallback(
    (k: number, animate = true) => {
      stopPlay()
      setStepMode(0)
      setPopover(null)
      setSuggest(null)
      setCurStep(k)
      const commit = () =>
        setBoard((b) => {
          if (!b) return b
          return {
            ...b,
            tokens: b.tokens.map((t) => {
              const p = positionInStep(b.steps, k, t.id, { x: t.x, y: t.y })
              return { ...t, x: p.x, y: p.y }
            }),
          }
        })
      const b = boardRef.current
      if (!animate || reducedMotion || !b) {
        commit()
        return
      }
      const moves = significantMoves(
        b.tokens.map((t) => ({
          id: t.id,
          from: { x: t.x, y: t.y },
          to: positionInStep(b.steps, k, t.id, { x: t.x, y: t.y }),
        })),
      )
      if (moves.length === 0) {
        commit()
        return
      }
      glide(moves, STEP_NAV_MS, commit)
    },
    [stopPlay, reducedMotion, glide],
  )

  /** Figuren animiert zu Zielpositionen gleiten lassen, dann in den State übernehmen. */
  const glideTo = useCallback(
    (targets: StepPositions) => {
      cancelAnim()
      const commit = () =>
        setBoard((prev) =>
          prev
            ? {
                ...prev,
                tokens: prev.tokens.map((t) => {
                  const p = targets[t.id]
                  return p ? { ...t, x: p.x, y: p.y } : t
                }),
              }
            : prev,
        )
      const b = boardRef.current
      if (!b || reducedMotion) {
        commit()
        return
      }
      const moves = significantMoves(
        b.tokens.map((t) => ({ id: t.id, from: { x: t.x, y: t.y }, to: targets[t.id] ?? { x: t.x, y: t.y } })),
      )
      if (moves.length === 0) {
        commit()
        return
      }
      glide(moves, STEP_NAV_MS, commit)
    },
    [reducedMotion, cancelAnim, glide],
  )

  /* ---- Assistent: nächsten Schritt vorschlagen ---- */

  /** Vorschlag ab Basis-Schrittfolge anhängen (base = steps ohne verworfenen Vorschlag). */
  const proposeFrom = (baseSteps: StepPositions[]) => {
    const b = boardRef.current
    if (!b) return
    const eff: StepPositions = {}
    for (const t of b.tokens) {
      eff[t.id] = positionInStep(baseSteps, baseSteps.length - 1, t.id, { x: t.x, y: t.y })
    }
    const s = suggestNextStep(b.tokens, eff, b.field, suggestCountRef.current++)
    if (!s) {
      setSuggest({
        text: 'Für einen Vorschlag brauche ich mindestens zwei Feldspielerinnen auf dem Feld.',
        stepIdx: null,
      })
      return
    }
    stopPlay()
    setStepMode(0)
    setDeleteArmed(false)
    setPopover(null)
    const idx = baseSteps.length
    setBoard((prev) => (prev ? { ...prev, steps: [...baseSteps, s.positions] } : prev))
    setCurStep(idx)
    setSuggest({ text: s.text, stepIdx: idx })
    glideTo(s.positions)
  }

  const onSuggestStep = () => {
    const b = boardRef.current
    if (b) proposeFrom(b.steps)
  }

  /** "Anders": Vorschlag verwerfen und direkt einen neuen anhängen. */
  const onSuggestOther = () => {
    const b = boardRef.current
    const cur = suggest
    if (!b || !cur) return
    proposeFrom(cur.stepIdx !== null ? b.steps.slice(0, cur.stepIdx) : b.steps)
  }

  const onSuggestDiscard = () => {
    const b = boardRef.current
    const cur = suggest
    setSuggest(null)
    if (!b || !cur || cur.stepIdx === null) return
    const baseSteps = b.steps.slice(0, cur.stepIdx)
    const k = baseSteps.length - 1
    const targets: StepPositions = {}
    for (const t of b.tokens) targets[t.id] = positionInStep(baseSteps, k, t.id, { x: t.x, y: t.y })
    setBoard((prev) => (prev ? { ...prev, steps: baseSteps } : prev))
    setCurStep(k)
    glideTo(targets)
  }

  const addStep = () => {
    const b = boardRef.current
    if (!b) return
    const last = b.steps.length - 1
    const eff: StepPositions = {}
    for (const t of b.tokens) eff[t.id] = positionInStep(b.steps, last, t.id, { x: t.x, y: t.y })
    stopPlay()
    setStepMode(0)
    setDeleteArmed(false)
    setSuggest(null)
    setBoard((prev) => (prev ? { ...prev, steps: [...prev.steps, { ...eff }] } : prev))
    // In den neuen Schritt springen (Positionen = geklonter letzter Schritt)
    setCurStep(b.steps.length)
    setBoard((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        tokens: prev.tokens.map((t) => {
          const p = eff[t.id] ?? { x: t.x, y: t.y }
          return { ...t, x: p.x, y: p.y }
        }),
      }
    })
  }

  const deleteCurrentStep = () => {
    const b = boardRef.current
    if (!b || b.steps.length <= 1) return
    const k = curStepRef.current
    const newSteps = b.steps.filter((_, i) => i !== k)
    const newCur = Math.min(k, newSteps.length - 1)
    stopPlay()
    setDeleteArmed(false)
    setSuggest(null)
    setCurStep(newCur)
    setBoard((prev) => {
      if (!prev) return prev
      return {
        ...prev,
        steps: newSteps,
        tokens: prev.tokens.map((t) => {
          const p = positionInStep(newSteps, newCur, t.id, { x: t.x, y: t.y })
          return { ...t, x: p.x, y: p.y }
        }),
      }
    })
  }

  /* ---- Abspielen: Bewegung zwischen den Schritten wird interpoliert ---- */

  const seek = useCallback(
    (u: number) => {
      const b = boardRef.current
      if (!b) return
      const pos = positionsAtProgress(b.steps, u)
      for (const t of b.tokens) {
        const p = pos[t.id]
        if (p) setTokenTransform(t.id, p.x, p.y)
      }
    },
    [setTokenTransform],
  )

  const onPlayPress = () => {
    const b = boardRef.current
    if (!b || b.steps.length < 2) return
    setPopover(null)
    setSelectedId(null)
    if (playing) {
      // Stopp: Abspielen abbrechen, zurück in die Grundstellung
      stopPlay()
      applyStep(0, false)
      return
    }
    if (reducedMotion) {
      // Reduzierte Bewegung: Schritt für Schritt springen statt animieren
      const next = stepMode >= b.steps.length - 1 ? 0 : stepMode + 1
      setStepMode(next)
      applyStep(next)
      return
    }
    stopPlay()
    applyStep(0, false)
    const dur = (b.steps.length - 1) * SEGMENT_MS
    setPlaying(true)
    runAnim(dur, seek, () => {
      setPlaying(false)
      applyStep(b.steps.length - 1, false)
    })
  }

  /* ---- Board-Mutationen ---- */

  const moveToken = useCallback((id: string, x: number, y: number) => {
    setBoard((b) =>
      b ? { ...b, tokens: b.tokens.map((t) => (t.id === id ? { ...t, x, y } : t)) } : b,
    )
  }, [])

  const moveMaterial = useCallback((id: string, x: number, y: number) => {
    setBoard((b) =>
      b ? { ...b, materials: b.materials.map((m) => (m.id === id ? { ...m, x, y } : m)) } : b,
    )
  }, [])

  /** Nach dem Loslassen: Position der Figur in den aktuellen Schritt schreiben. */
  const onTokenDropped = useCallback((id: string) => {
    setBoard((b) => {
      if (!b) return b
      const t = b.tokens.find((x) => x.id === id)
      if (!t) return b
      const k = curStepRef.current
      const steps = b.steps.map((s, i) => (i === k ? { ...s, [id]: { x: t.x, y: t.y } } : s))
      return { ...b, steps }
    })
  }, [])

  const openPopover = (kind: 'token' | 'material', id: string, clientX: number, clientY: number) => {
    const b = boardRef.current
    if (!b) return
    let title: string
    if (kind === 'token') {
      const t = b.tokens.find((x) => x.id === id)
      if (!t) return
      title =
        t.kind === 'ball' ? 'Ball' : t.kind === 'opp' ? `Abwehr ${t.label ?? ''}`.trim() : (t.label ?? 'Spielerin')
      setSelectedId(id)
    } else {
      const m = b.materials.find((x) => x.id === id)
      if (!m) return
      title = MATERIAL_LABEL[m.kind]
      setSelectedId(null)
    }
    setPopover({
      kind,
      id,
      title,
      x: Math.min(window.innerWidth - 100, Math.max(100, clientX)),
      y: clientY,
      below: clientY < 170,
    })
  }

  const onPopoverDelete = () => {
    const p = popover
    if (!p) return
    setPopover(null)
    if (p.kind === 'token') {
      setSelectedId(null)
      setBoard((b) => {
        if (!b) return b
        return {
          ...b,
          tokens: b.tokens.filter((t) => t.id !== p.id),
          steps: b.steps.map((s) => {
            const rest = { ...s }
            delete rest[p.id]
            return rest
          }),
        }
      })
    } else {
      setBoard((b) => (b ? { ...b, materials: b.materials.filter((m) => m.id !== p.id) } : b))
    }
  }

  const dragHandlers = useBoardDrag({
    field: board?.field ?? 'half',
    disabled: playing || view3d,
    getToken: (id) => boardRef.current?.tokens.find((t) => t.id === id),
    getMaterial: (id) => boardRef.current?.materials.find((m) => m.id === id),
    moveToken,
    moveMaterial,
    onTokenDropped,
    onTapToken: (id, cx, cy) => openPopover('token', id, cx, cy),
    onTapMaterial: (id, cx, cy) => openPopover('material', id, cx, cy),
    onTapBackground: () => {
      setPopover(null)
      setSelectedId(null)
    },
    onDragStart: () => setPopover(null),
  })

  /* ---- Feld / Abwehr / Figuren ---- */

  const hasOpp = board?.tokens.some((t) => t.kind === 'opp') ?? false
  const hasBall = board?.tokens.some((t) => t.kind === 'ball') ?? false

  const toggleDefense = () => {
    stopPlay()
    setToolsOpen(false)
    setBoard((b) => {
      if (!b) return b
      if (b.tokens.some((t) => t.kind === 'opp')) {
        const oppIds = new Set(b.tokens.filter((t) => t.kind === 'opp').map((t) => t.id))
        return {
          ...b,
          tokens: b.tokens.filter((t) => !oppIds.has(t.id)),
          steps: b.steps.map((s) => {
            const rest = { ...s }
            for (const id of oppIds) delete rest[id]
            return rest
          }),
        }
      }
      const opp = oppDefenseTokens()
      const base = { ...b.steps[0] }
      for (const t of opp) base[t.id] = { x: t.x, y: t.y }
      return {
        ...b,
        tokens: [...b.tokens, ...opp],
        steps: b.steps.map((s, i) => (i === 0 ? base : s)),
      }
    })
  }

  const setField = (f: 'full' | 'half') => {
    stopPlay()
    setBoard((b) => {
      if (!b || b.field === f) return b
      if (f === 'full') return { ...b, field: f }
      // Halbfeld: alles in die sichtbare Angriffshälfte holen (auch in den Schritten)
      const maxY = (FIELD_H / 2 - 0.6) / FIELD_H
      const clampY = (y: number) => Math.min(y, maxY)
      return {
        ...b,
        field: f,
        tokens: b.tokens.map((t) => ({ ...t, y: clampY(t.y) })),
        materials: b.materials.map((m) => ({ ...m, y: clampY(m.y) })),
        steps: b.steps.map((s) => {
          const out: StepPositions = {}
          for (const [id, p] of Object.entries(s)) out[id] = { x: p.x, y: clampY(p.y) }
          return out
        }),
      }
    })
  }

  /** Figur ergänzen — landet in der Grundstellung (Schritt 1) und gilt fortan. */
  const addFigure = (kind: 'own' | 'opp' | 'ball') => {
    setToolsOpen(false)
    setBoard((b) => {
      if (!b) return b
      if (kind === 'ball' && b.tokens.some((t) => t.kind === 'ball')) return b
      let label: string | undefined
      if (kind === 'own') {
        const used = new Set(b.tokens.filter((t) => t.kind === 'own').map((t) => t.label))
        label =
          ['TW', 'LA', 'RA', 'KM', 'RL', 'RM', 'RR'].find((p) => !used.has(p)) ??
          `S${b.tokens.filter((t) => t.kind === 'own').length + 1}`
      } else if (kind === 'opp') {
        label = String(b.tokens.filter((t) => t.kind === 'opp').length + 1)
      }
      const n = b.tokens.length
      const pos = {
        x: Math.min(0.9, Math.max(0.1, 0.5 + ((n % 5) - 2) * 0.09)),
        y: b.field === 'half' ? 0.4 : 0.58,
      }
      const tokenId = uid()
      return {
        ...b,
        tokens: [...b.tokens, { id: tokenId, kind, label, ...pos }],
        steps: b.steps.map((s, i) => (i === 0 ? { ...s, [tokenId]: pos } : s)),
      }
    })
  }

  const resetTransient = useCallback(() => {
    stopPlay()
    setStepMode(0)
    setSelectedId(null)
    setPopover(null)
    setDeleteArmed(false)
    setSuggest(null)
  }, [stopPlay])

  const loadBoard = (id: string) => {
    void (async () => {
      const b = await db.boards.get(id)
      if (!b) return
      skipPersistRef.current = true
      setBoard(ensureSteps(b))
      setCurStep(0)
      resetTransient()
      setPresetDesc(null)
      setSheetView(null)
    })()
  }

  const createBoard = (kind: NewBoardKind) => {
    void (async () => {
      const nb = makeNewBoard(kind)
      await db.boards.put(nb)
      skipPersistRef.current = true
      setBoard(nb)
      setCurStep(0)
      resetTransient()
      setPresetDesc(null)
      setSheetView(null)
    })()
  }

  const loadLibraryEntry = (entry: LibraryEntry) => {
    void (async () => {
      const nb = buildLibraryBoard(entry)
      await db.boards.put(nb)
      skipPersistRef.current = true
      setBoard(nb)
      setCurStep(0)
      resetTransient()
      setPresetDesc(entry.description)
      setSheetView(null)
    })()
  }

  const renameBoard = (id: string, title: string) => {
    void db.boards.update(id, { title, updatedAt: new Date().toISOString() })
    if (boardRef.current?.id === id) {
      skipPersistRef.current = true
      setBoard((b) => (b ? { ...b, title } : b))
    }
  }

  const deleteBoard = (id: string) => {
    void (async () => {
      await db.boards.delete(id)
      if (boardRef.current?.id !== id) return
      const rest = await db.boards.orderBy('updatedAt').reverse().limit(1).toArray()
      let nb = rest[0]
      if (!nb) {
        nb = makeNewBoard('leer')
        await db.boards.put(nb)
      }
      skipPersistRef.current = true
      setBoard(ensureSteps(nb))
      setCurStep(0)
      resetTransient()
      setPresetDesc(null)
    })()
  }

  /* ---- Material aus der Ablage aufs Feld ziehen ---- */

  const setGhost = (g: { kind: MaterialKind; x: number; y: number } | null) => {
    ghostRef.current = g
    setGhostState(g)
  }

  const addMaterial = (kind: MaterialKind, x: number, y: number) => {
    setBoard((b) => (b ? { ...b, materials: [...b.materials, { id: uid(), kind, x, y }] } : b))
  }

  const matPointerDown = (kind: MaterialKind) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    matDragRef.current = {
      kind,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      moved: false,
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* unkritisch */
    }
  }

  const matPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = matDragRef.current
    const svg = svgRef.current
    if (!d || e.pointerId !== d.pointerId || !svg) return
    if (Math.abs(e.clientX - d.startClientX) + Math.abs(e.clientY - d.startClientY) > 6) {
      if (!d.moved) setToolsOpen(false) // Seitenleiste weg, damit das Feld frei ist
      d.moved = true
    }
    if (!d.moved) return
    const fieldMode = boardRef.current?.field ?? 'half'
    const raw = svgPointNorm(svg, e.clientX, e.clientY)
    const inCourt =
      raw.x > -0.06 && raw.x < 1.06 && raw.y > -0.05 && raw.y < (fieldMode === 'half' ? 0.55 : 1.05)
    setGhost(inCourt ? { kind: d.kind, ...clampNorm(raw, fieldMode) } : null)
  }

  const matPointerEnd = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = matDragRef.current
    if (!d || e.pointerId !== d.pointerId) return
    matDragRef.current = null
    const g = ghostRef.current
    setGhost(null)
    if (e.type === 'pointercancel') return
    setToolsOpen(false)
    if (g) {
      addMaterial(g.kind, g.x, g.y)
    } else if (!d.moved) {
      const b = boardRef.current
      const n = b?.materials.length ?? 0
      const fieldMode = b?.field ?? 'half'
      const p = clampNorm(
        {
          x: 0.5 + ((n % 3) - 1) * 0.13,
          y: (fieldMode === 'half' ? 0.3 : 0.5) + ((Math.floor(n / 3) % 3) - 1) * 0.055,
        },
        fieldMode,
      )
      addMaterial(d.kind, p.x, p.y)
    }
  }

  /* ---- Teilen ---- */

  const acceptImport = (b: TacticsBoard) => {
    void (async () => {
      await db.boards.put(b)
      skipPersistRef.current = true
      setBoard(b)
      setCurStep(0)
      resetTransient()
      setPresetDesc(null)
      setImportOffer(null)
      setSheetView(null)
      clearShareHash()
    })()
  }

  const shareLink = async () => {
    const b = boardRef.current
    if (!b) return
    setShareBusy(true)
    setShareMsg(null)
    try {
      const url = await boardToShareUrl(b)
      if (navigator.share) {
        await navigator.share({ title: b.title || 'Spielzug', url })
        setShareMsg('Geteilt. Der komplette Zug steckt im Link — kein Konto nötig.')
      } else {
        await navigator.clipboard.writeText(url)
        setShareMsg('Link kopiert — einfach in WhatsApp & Co. einfügen.')
      }
    } catch {
      setShareMsg(null)
    } finally {
      setShareBusy(false)
    }
  }

  const shareImage = async () => {
    const b = boardRef.current
    const svg = svgRef.current
    if (!b || !svg) return
    setShareBusy(true)
    setShareMsg(null)
    try {
      // In der 3D-Ansicht sind die SVG-Figuren versteckt — fürs Bild wieder einblenden
      const clone = svg.cloneNode(true) as SVGSVGElement
      clone.querySelectorAll<SVGGElement>('[data-hide3d]').forEach((g) => g.removeAttribute('style'))
      const blob = await boardToPngBlob(clone, fieldColors)
      if (!blob) {
        setShareMsg('Bild konnte nicht erzeugt werden.')
        return
      }
      const file = new File([blob], `${b.title || 'spielzug'}.png`, { type: 'image/png' })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: b.title || 'Spielzug' })
        setShareMsg('Bild geteilt.')
      } else {
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = file.name
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 5000)
        setShareMsg('Bild heruntergeladen.')
      }
    } catch {
      setShareMsg(null)
    } finally {
      setShareBusy(false)
    }
  }

  const onImportFile = async (file: File | undefined) => {
    if (!file) return
    const b = await boardFromFile(file)
    if (b) setImportOffer(b)
    else setShareMsg('Datei konnte nicht gelesen werden — ist es eine .taktik.json?')
  }

  /* ---- Render ---- */

  if (!board) {
    return (
      <div className="flex h-[50dvh] items-center justify-center font-display uppercase tracking-wide text-muted">
        Lädt …
      </div>
    )
  }

  const hint = view3d ? HINT_3D : (presetDesc ?? HINT_DEFAULT)
  const playLabel = reducedMotion
    ? stepMode === 0
      ? 'Schritt'
      : `Schritt ${stepMode + 1}/${steps.length}`
    : playing
      ? 'Stopp'
      : 'Abspielen'

  // Pfeile: aktueller Schritt → nächster Schritt (nicht während des Abspielens)
  const arrows: CourtArrow[] =
    !playing && curStep < steps.length - 1
      ? stepArrows(steps[curStep], steps[curStep + 1]).map((a) => ({
          ...a,
          isBall: board.tokens.find((t) => t.id === a.id)?.kind === 'ball',
        }))
      : []

  const courtVars = {
    '--court': fieldColors.court,
    '--court-area': fieldColors.area,
    '--court-lines': fieldColors.lines,
  } as CSSProperties

  // Feld-Ebene exakt im ViewBox-Seitenverhältnis — nötig, damit die
  // 3D-Aufsteller (HTML-Overlay) deckungsgleich auf dem SVG-Feld stehen.
  const vbH = board.field === 'half' ? VIEW_H_HALF : VIEW_H_FULL
  const planeW = boxSize.w > 0 ? Math.min(boxSize.w, (boxSize.h * VIEW_W) / vbH) : 0
  const planeH = planeW > 0 ? (planeW * vbH) / VIEW_W : 0
  const chipPx = planeW * (2.24 / VIEW_W)
  const ballPx = planeW * (1.3 / VIEW_W)
  const slabT = Math.min(22, Math.max(10, planeW * 0.05))
  const orbitActive = orbitIsActive()

  const boardArea = (
    <div
      ref={setBoardBox}
      className={`relative overflow-hidden rounded-2xl shadow-card ${present ? 'flex-1' : ''}`}
      style={{
        ...courtVars,
        background: `color-mix(in srgb, ${fieldColors.court} 55%, #0e1116)`,
        ...(present
          ? {}
          : {
              // Am Handy mindestens 2/3 der Bildschirmhöhe (67dvh) — aber nie so
              // hoch, dass die Schrittleiste mit Abspielen aus dem Bild rutscht
              // (Abstand = UI über dem Feld + Schrittleiste). 3D hat weniger UI
              // darüber. Die Beschreibung darunter darf auf kleinen Handys
              // unter den Rand wandern.
              height: view3d
                ? 'max(calc(100dvh - 304px), min(calc(100dvh - 161px), 67dvh))'
                : 'max(calc(100dvh - 356px), min(calc(100dvh - 219px), 67dvh))',
              minHeight: 300,
              maxHeight: 720,
            }),
      }}
    >
      {/* Perspektiv-Bühne fürs Diorama */}
      <div
        className="flex h-full w-full items-center justify-center"
        style={{ perspective: view3d ? '1100px' : undefined }}
      >
        <div
          className="relative"
          style={{
            width: planeW > 0 ? planeW : '100%',
            height: planeH > 0 ? planeH : '100%',
            transform: view3d
              ? `scale(${orbit.zoom}) rotateX(${orbit.rx}deg) rotateZ(${orbit.rz}deg)`
              : undefined,
            transformStyle: view3d ? 'preserve-3d' : undefined,
            transition: orbitActive ? undefined : 'transform 320ms ease',
          }}
        >
          <Court
            field={board.field}
            tokens={board.tokens}
            materials={board.materials}
            arrows={arrows}
            selectedId={selectedId}
            ghost={ghost}
            svgRef={svgRef}
            registerTokenEl={registerTokenEl}
            hideFigures={view3d}
            {...dragHandlers}
          />
          {view3d && planeW > 0 && <Slab w={planeW} h={planeH} t={slabT} court={fieldColors.court} />}
          {view3d && planeW > 0 && (
            <Layer3D
              tokens={board.tokens}
              materials={board.materials}
              field={board.field}
              rx={orbit.rx}
              rz={orbit.rz}
              animate={!orbitActive}
              chipPx={chipPx}
              ballPx={ballPx}
              register={register3d}
            />
          )}
        </div>
      </div>
      {/* Orbit-Fläche über dem Feld (nur 3D) */}
      {view3d && (
        <div
          ref={orbitTargetRef}
          className="absolute inset-0"
          role="application"
          aria-label="3D-Ansicht — Ziehen dreht das Feld, Kneifen zoomt"
          style={{ touchAction: 'none', cursor: 'grab', overscrollBehavior: 'none' }}
          {...orbitHandlers}
        />
      )}
      {/* Overlay-Knöpfe */}
      <div className="absolute right-2 top-2 flex gap-1.5">
        {view3d && (
          <button
            aria-label="3D-Ansicht zurücksetzen"
            onClick={resetOrbit}
            className="grid h-11 w-11 place-items-center rounded-xl bg-black/45 text-white active:bg-black/60"
          >
            <Icon d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3M4.5 13.5v-4h4" className="h-5 w-5" />
          </button>
        )}
        <button
          aria-label={present ? 'Vollbild beenden' : 'Vollbild — Board groß zeigen'}
          onClick={() => setPresent((v) => !v)}
          className="grid h-11 w-11 place-items-center rounded-xl bg-black/45 text-white active:bg-black/60"
        >
          <Icon d={present ? IC_CLOSE : IC_EXPAND} className="h-5 w-5" />
        </button>
      </div>
    </div>
  )

  const stepBar = (
    <div className="mt-2 flex items-center gap-2">
      <div
        className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5"
        role="group"
        aria-label="Schritte des Spielzugs"
      >
        {steps.map((_, i) => (
          <button
            key={i}
            aria-label={`Schritt ${i + 1}${i === curStep ? ' (aktiv)' : ''}`}
            aria-current={i === curStep ? 'step' : undefined}
            onClick={() => applyStep(i)}
            className={`min-h-11 min-w-11 flex-none rounded-full font-display text-[14px] font-bold ${
              i === curStep
                ? 'bg-btn-bg text-btn-ink'
                : 'border border-line bg-card text-ink'
            }`}
          >
            {i + 1}
          </button>
        ))}
        {!view3d && (
          <button
            aria-label="Neuen Schritt hinzufügen"
            onClick={addStep}
            className="grid h-11 w-11 flex-none place-items-center rounded-full border border-dashed border-accent text-accent active:bg-accent-soft"
          >
            <Icon d={IC_PLUS} className="h-4 w-4" />
          </button>
        )}
        {!view3d && (
          <button
            aria-label="Nächsten Schritt vom Assistenten vorschlagen lassen"
            onClick={onSuggestStep}
            className="grid h-11 w-11 flex-none place-items-center rounded-full bg-accent-soft text-accent active:opacity-80"
          >
            <Icon d={IC_SPARK} className="h-5 w-5" />
          </button>
        )}
        {!view3d && steps.length > 1 && (
          <button
            aria-label={deleteArmed ? `Schritt ${curStep + 1} wirklich löschen` : `Schritt ${curStep + 1} löschen`}
            onClick={() => {
              if (deleteArmed) deleteCurrentStep()
              else setDeleteArmed(true)
            }}
            onBlur={() => setDeleteArmed(false)}
            className={`inline-flex min-h-11 min-w-11 flex-none items-center justify-center gap-1 rounded-full px-3 text-[12px] font-semibold ${
              deleteArmed ? 'bg-crit text-white' : 'border border-line text-muted'
            }`}
          >
            <Icon d={IC_TRASH} className="h-4 w-4" />
            {deleteArmed ? 'Wirklich?' : ''}
          </button>
        )}
      </div>
      <Button
        onClick={onPlayPress}
        disabled={steps.length < 2}
        className="flex-none px-3"
        aria-label={
          playing
            ? 'Abspielen stoppen'
            : 'Spielzug abspielen — Bewegung zwischen den Schritten wird automatisch ergänzt'
        }
      >
        <Icon d={playing ? IC_STOP : IC_PLAY} className="h-4 w-4" />
        {playLabel}
      </Button>
    </div>
  )

  const suggestBanner = suggest && (
    <div
      role="status"
      className="mt-2 flex flex-col gap-2 rounded-xl border border-accent/60 bg-accent-soft p-2.5"
    >
      <p className="flex items-start gap-2 text-[12.5px] font-semibold leading-snug text-accent">
        <Icon d={IC_SPARK} className="mt-0.5 h-4 w-4 flex-none" />
        <span>{suggest.text}</span>
      </p>
      {suggest.stepIdx !== null ? (
        <div className="flex gap-2">
          <button
            onClick={() => setSuggest(null)}
            className="min-h-11 flex-1 rounded-lg bg-accent px-2 text-[12px] font-bold uppercase tracking-wide text-btn-ink active:opacity-85"
          >
            Passt so
          </button>
          <button
            onClick={onSuggestOther}
            className="min-h-11 flex-1 rounded-lg border border-accent px-2 text-[12px] font-bold uppercase tracking-wide text-accent active:bg-card"
          >
            Anders
          </button>
          <button
            onClick={onSuggestDiscard}
            className="min-h-11 flex-1 rounded-lg border border-line bg-card px-2 text-[12px] font-semibold text-muted active:opacity-80"
          >
            Verwerfen
          </button>
        </div>
      ) : (
        <button
          onClick={() => setSuggest(null)}
          className="min-h-11 self-start rounded-lg border border-accent px-4 text-[12px] font-bold uppercase tracking-wide text-accent active:bg-card"
        >
          Alles klar
        </button>
      )}
    </div>
  )

  return (
    <div className={present ? undefined : 'flex flex-col'}>
      {/* Kopfzeile: Titel (inline editierbar) + Meine Züge */}
      {!present && !view3d && (
        <div className="flex items-center gap-2">
          <input
            value={board.title}
            onChange={(e) => setBoard((b) => (b ? { ...b, title: e.target.value } : b))}
            aria-label="Name des Spielzugs — antippen zum Umbenennen"
            placeholder="Name des Spielzugs"
            className="min-h-11 min-w-0 flex-1 border-b border-dashed border-muted/60 bg-transparent font-display text-[18px] font-bold uppercase tracking-wide text-ink outline-none focus:border-accent"
          />
          <span
            aria-live="polite"
            className="inline-flex flex-none items-center gap-1 text-[10.5px] font-semibold text-muted"
          >
            {saveState === 'saving' ? (
              <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-accent" aria-hidden="true" />
            ) : (
              <Icon d={IC_CHECK} className="h-3.5 w-3.5 text-ok" />
            )}
            {saveState === 'saving' ? 'Speichert' : 'Gespeichert'}
          </span>
          <button
            onClick={() => setSheetView('boards')}
            className="inline-flex min-h-11 flex-none items-center gap-1.5 rounded-xl bg-accent-soft px-3 font-display text-[12px] font-bold uppercase tracking-wide text-accent active:opacity-80"
          >
            <Icon d={IC_BOOKMARK} className="h-4 w-4" />
            Meine Züge
          </button>
        </div>
      )}

      {/* 3D: reduzierte Leiste — nur zurück zum Bearbeiten + Titel */}
      {!present && view3d && (
        <div className="flex items-center gap-2">
          <button
            onClick={() => setView3d(false)}
            className="inline-flex min-h-11 flex-none items-center gap-1.5 rounded-xl bg-accent-soft px-3 font-display text-[12px] font-bold uppercase tracking-wide text-accent active:opacity-80"
          >
            <Icon d={IC_CUBE} className="h-4 w-4" />
            2D · Bearbeiten
          </button>
          <p className="min-w-0 flex-1 truncate text-right font-display text-[14px] font-bold uppercase tracking-wide text-muted">
            {board.title || 'Spielzug'}
          </p>
        </div>
      )}

      {/* Werkzeugleiste: Feldwahl + 3D links, Werkzeuge-Panel rechts */}
      {!present && !view3d && (
        <div className="mt-2 flex items-center gap-2">
          <div className="w-30 flex-none">
            <Segmented<'full' | 'half'>
              options={[
                { value: 'full', label: 'Ganz' },
                { value: 'half', label: 'Halb' },
              ]}
              value={board.field}
              onChange={setField}
            />
          </div>
          <Chip
            pressed={view3d}
            onClick={() => {
              setToolsOpen(false)
              setPopover(null)
              setSelectedId(null)
              setView3d((v) => !v)
            }}
            ariaLabel="3D-Diorama-Ansicht umschalten"
          >
            <Icon d={IC_CUBE} /> {view3d ? '2D' : '3D'}
          </Chip>
          <div className="min-w-0 flex-1" />
          <button
            onClick={() => setToolsOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={toolsOpen}
            className="inline-flex min-h-11 flex-none items-center gap-1.5 rounded-xl bg-accent-soft px-3 font-display text-[12px] font-bold uppercase tracking-wide text-accent active:opacity-80"
          >
            <Icon d={IC_TOOLS} className="h-4 w-4" />
            Werkzeuge
          </button>
        </div>
      )}

      {/* Feld + Schrittleiste — normal oder als Vollbild-Präsentation */}
      {present ? (
        <div className="fixed inset-0 z-50 flex flex-col bg-bg p-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p className="mb-2 truncate px-1 font-display text-[16px] font-bold uppercase tracking-wide text-ink">
            {board.title || 'Spielzug'}
          </p>
          {boardArea}
          {stepBar}
          {suggestBanner}
        </div>
      ) : (
        <>
          <div className="mt-1" />
          {boardArea}
          {stepBar}
          {suggestBanner}
          <p className="mt-1.5 px-1 text-[11.5px] leading-snug text-muted">{hint}</p>
        </>
      )}

      {/* Popover: Figur / Material entfernen */}
      {popover && (
        <>
          <button
            aria-label="Popover schließen"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => setPopover(null)}
          />
          <div
            role="dialog"
            aria-label={popover.title}
            className="fixed z-50 w-44 rounded-xl border border-line bg-card p-1.5 shadow-card"
            style={{
              left: popover.x,
              top: popover.y,
              transform: popover.below ? 'translate(-50%, 16px)' : 'translate(-50%, calc(-100% - 16px))',
            }}
          >
            <p className="truncate px-2 py-1 text-[11px] font-semibold text-muted">{popover.title}</p>
            <button
              className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-[13px] font-semibold text-crit active:bg-crit-soft"
              onClick={onPopoverDelete}
            >
              <Icon d={IC_TRASH} className="h-4 w-4" />
              Vom Feld entfernen
            </button>
          </div>
        </>
      )}

      {/* Werkzeuge-Seitenleiste (Overlay von rechts) */}
      <button
        aria-label="Werkzeuge schließen"
        tabIndex={toolsOpen ? 0 : -1}
        onClick={() => setToolsOpen(false)}
        className={`fixed inset-0 z-40 bg-black/20 transition-opacity duration-200 ${
          toolsOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />
      {/* Mobil: halbhohes Bottom-Sheet (Feld bleibt sichtbar zum Reinziehen) — ab lg: Seitenleiste rechts */}
      <aside
        role="dialog"
        aria-label="Werkzeuge"
        inert={!toolsOpen}
        className={`fixed inset-x-0 bottom-0 z-50 flex max-h-[54dvh] flex-col gap-4 overflow-y-auto rounded-t-3xl border-t border-line bg-bg p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-card transition-transform duration-200 lg:inset-x-auto lg:right-0 lg:top-0 lg:max-h-none lg:w-[300px] lg:rounded-none lg:border-l lg:border-t-0 lg:pt-[max(1rem,env(safe-area-inset-top))] ${
          toolsOpen
            ? 'translate-x-0 translate-y-0'
            : 'translate-y-full lg:translate-x-full lg:translate-y-0'
        }`}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[15px] font-bold uppercase tracking-wide text-ink">Werkzeuge</h2>
          <button
            aria-label="Werkzeuge schließen"
            onClick={() => setToolsOpen(false)}
            className="grid h-11 w-11 place-items-center rounded-xl text-muted active:bg-card-2"
          >
            <Icon d={IC_CLOSE} className="h-5 w-5" />
          </button>
        </div>

        <div>
          <p className="mb-1.5 px-1 font-display text-[11px] font-bold uppercase tracking-wide text-muted">
            Figuren aufs Feld
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => addFigure('own')}
              className="flex flex-col items-center gap-1 rounded-xl border border-line bg-card px-1 py-2.5 active:border-accent"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="#ffffff" stroke="var(--club-700)" strokeWidth="2.4" />
              </svg>
              <span className="text-[11px] font-semibold text-ink">Spielerin</span>
            </button>
            <button
              onClick={() => addFigure('opp')}
              className="flex flex-col items-center gap-1 rounded-xl border border-line bg-card px-1 py-2.5 active:border-accent"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="#272c35" stroke="rgba(255,255,255,0.7)" strokeWidth="1.6" />
              </svg>
              <span className="text-[11px] font-semibold text-ink">Abwehr</span>
            </button>
            <button
              onClick={() => addFigure('ball')}
              disabled={hasBall}
              className="flex flex-col items-center gap-1 rounded-xl border border-line bg-card px-1 py-2.5 active:border-accent disabled:opacity-40"
            >
              <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
                <circle cx="12" cy="12" r="7.5" fill="var(--club-acc)" stroke="var(--club-acc-ink)" strokeWidth="1" />
              </svg>
              <span className="text-[11px] font-semibold text-ink">Ball</span>
            </button>
          </div>
          <button
            onClick={toggleDefense}
            aria-pressed={hasOpp}
            className={`mt-1.5 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 text-[12.5px] font-semibold ${
              hasOpp ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-card text-ink'
            }`}
          >
            <Icon d={IC_SHIELD} className="h-4 w-4" />
            {hasOpp ? 'Abwehr 6:0 entfernen' : 'Abwehr 6:0 aufstellen'}
          </button>
        </div>

        <div>
          <p className="mb-1.5 px-1 font-display text-[11px] font-bold uppercase tracking-wide text-muted">
            Material — antippen oder aufs Feld ziehen
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {MATERIAL_KINDS.map((k) => (
              <button
                key={k}
                onPointerDown={matPointerDown(k)}
                onPointerMove={matPointerMove}
                onPointerUp={matPointerEnd}
                onPointerCancel={matPointerEnd}
                style={{ touchAction: 'none' }}
                className="flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border border-line bg-card px-1 py-1.5 text-[10px] font-semibold text-muted active:border-accent"
              >
                <svg viewBox="-2 -2 4 4" className="h-6 w-6" aria-hidden="true">
                  <MatGlyph kind={k} />
                </svg>
                {MATERIAL_LABEL[k]}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 px-1 font-display text-[11px] font-bold uppercase tracking-wide text-muted">Mehr</p>
          <div className="flex flex-col gap-1.5">
            <button
              onClick={() => {
                setToolsOpen(false)
                setSheetView('assistent')
              }}
              className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-accent/60 bg-accent-soft px-3 text-left text-[13px] font-bold text-accent active:opacity-85"
            >
              <Icon d={IC_SPARK} className="h-4.5 w-4.5" />
              <span className="flex-1">Spielzug planen (Assistent)</span>
              <Icon d={IC_CHEV} className="h-4 w-4" />
            </button>
            {(
              [
                [IC_BOOK, 'Bibliothek', () => setSheetView('bibliothek')],
                [IC_SHARE, 'Teilen', () => { setShareMsg(null); setSheetView('teilen') }],
                [IC_PALETTE, 'Feldfarben', () => setSheetView('farben')],
                [IC_PLUS, 'Neuer Zug', () => setSheetView('new')],
              ] as [string, string, () => void][]
            ).map(([d, label, action]) => (
              <button
                key={label}
                onClick={() => {
                  setToolsOpen(false)
                  action()
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-line bg-card px-3 text-left text-[13px] font-semibold text-ink active:border-accent"
              >
                <Icon d={d} className="h-4.5 w-4.5 text-accent" />
                <span className="flex-1">{label}</span>
                <Icon d={IC_CHEV} className="h-4 w-4 text-muted" />
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Sheets */}
      <BoardsSheet
        open={sheetView === 'boards'}
        onClose={() => setSheetView(null)}
        currentId={board.id}
        onLoad={loadBoard}
        onRename={renameBoard}
        onDelete={deleteBoard}
        onNew={() => setSheetView('new')}
      />
      <Sheet open={sheetView === 'teilen'} onClose={() => setSheetView(null)} title="Zug teilen">
        <div className="flex flex-col gap-2">
          <Button onClick={() => void shareLink()} disabled={shareBusy}>
            <Icon d={IC_SHARE} className="h-4 w-4" /> Link teilen (WhatsApp & Co.)
          </Button>
          <p className="-mt-1 px-1 text-[11.5px] text-muted">
            Der komplette Spielzug steckt im Link — wer ihn öffnet, kann ihn direkt
            übernehmen und weiterbearbeiten.
          </p>
          <Button variant="secondary" onClick={() => void shareImage()} disabled={shareBusy}>
            Als Bild teilen / speichern
          </Button>
          <div className="mt-1 flex gap-2">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => boardRef.current && downloadBoardFile(boardRef.current)}
            >
              Datei sichern
            </Button>
            <Button variant="secondary" className="flex-1" onClick={() => importFileRef.current?.click()}>
              Datei importieren …
            </Button>
          </div>
          <input
            ref={importFileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              void onImportFile(f)
            }}
          />
          {shareMsg && <p className="px-1 text-[12px] font-semibold text-ok">{shareMsg}</p>}
        </div>
      </Sheet>
      <Sheet open={importOffer !== null} onClose={() => { setImportOffer(null); clearShareHash() }} title="Geteilten Zug übernehmen?">
        {importOffer && (
          <div className="flex flex-col gap-3">
            <p className="text-[14px] text-ink">
              <span className="font-display font-bold uppercase tracking-wide">{importOffer.title || 'Ohne Titel'}</span>
              <span className="text-muted">
                {' '}— {importOffer.steps.length} {importOffer.steps.length === 1 ? 'Schritt' : 'Schritte'},{' '}
                {importOffer.tokens.length} Figuren
              </span>
            </p>
            <div className="flex gap-2">
              <Button className="flex-1" onClick={() => acceptImport(importOffer)}>
                Übernehmen
              </Button>
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => { setImportOffer(null); clearShareHash() }}
              >
                Verwerfen
              </Button>
            </div>
            <p className="text-[11.5px] text-muted">
              Wird als eigener Zug unter „Meine Züge" gespeichert — dein aktueller Zug bleibt erhalten.
            </p>
          </div>
        )}
      </Sheet>
      <LibrarySheet open={sheetView === 'bibliothek'} onClose={() => setSheetView(null)} onPick={loadLibraryEntry} />
      <FieldColorsSheet open={sheetView === 'farben'} onClose={() => setSheetView(null)} fieldColors={fieldColors} />
      <PlannerSheet open={sheetView === 'assistent'} onClose={() => setSheetView(null)} onPick={loadLibraryEntry} />
      <NewBoardSheet
        open={sheetView === 'new'}
        onClose={() => setSheetView(null)}
        onPlanner={() => setSheetView('assistent')}
        onCreate={createBoard}
      />
    </div>
  )
}
