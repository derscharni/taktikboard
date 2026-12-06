import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../lib/db'
import type { TacticsBoard } from '../../lib/types'
import { Badge, Button, Card, Sheet } from '../../components/ui'
import { IC_PLUS, Icon } from './icons'

/** "Meine Züge"-Sheet mit Mini-Vorschau. */

/** "10.07.2026, 18:42" (lokale Zeit) */
function fmtStamp(iso: string): string {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}, ${p(d.getHours())}:${p(d.getMinutes())}`
}

/* ---------- "Meine Züge"-Sheet ---------- */

export default function BoardsSheet({
  open,
  onClose,
  currentId,
  onLoad,
  onRename,
  onDelete,
  onNew,
}: {
  open: boolean
  onClose: () => void
  currentId: string | null
  onLoad: (id: string) => void
  onRename: (id: string, title: string) => void
  onDelete: (id: string) => void
  onNew: () => void
}) {
  const boards = useLiveQuery(() => db.boards.orderBy('updatedAt').reverse().toArray(), [])
  const [renameId, setRenameId] = useState<string | null>(null)
  const [renameVal, setRenameVal] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const [tagEditId, setTagEditId] = useState<string | null>(null)
  const [tagVal, setTagVal] = useState('')

  useEffect(() => {
    if (!open) {
      setRenameId(null)
      setConfirmId(null)
      setTagFilter(null)
      setTagEditId(null)
    }
  }, [open])

  const allTags = Array.from(
    new Set((boards ?? []).flatMap((b) => b.tags ?? [])),
  ).sort((a, b) => a.localeCompare(b, 'de'))
  const visibleBoards = (boards ?? []).filter(
    (b) => tagFilter === null || (b.tags ?? []).includes(tagFilter),
  )

  async function addTag(id: string) {
    const tag = tagVal.trim()
    setTagVal('')
    if (tag === '') {
      setTagEditId(null)
      return
    }
    const b = await db.boards.get(id)
    if (!b) return
    const tags = Array.from(new Set([...(b.tags ?? []), tag]))
    await db.boards.update(id, { tags })
    setTagEditId(null)
  }

  async function removeTag(id: string, tag: string) {
    const b = await db.boards.get(id)
    if (!b) return
    const tags = (b.tags ?? []).filter((t) => t !== tag)
    await db.boards.update(id, { tags })
    if (tagFilter === tag && !(boards ?? []).some((x) => x.id !== id && (x.tags ?? []).includes(tag))) {
      setTagFilter(null)
    }
  }

  const saveRename = (id: string) => {
    onRename(id, renameVal.trim() || 'Ohne Titel')
    setRenameId(null)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Meine Züge">
      <div className="flex flex-col gap-2">
        <Button variant="secondary" onClick={onNew}>
          <Icon d={IC_PLUS} className="h-4 w-4" /> Neuer Zug
        </Button>
        {allTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Nach Tag filtern">
            <button
              aria-pressed={tagFilter === null}
              onClick={() => setTagFilter(null)}
              className={`min-h-11 rounded-full px-3 text-[12px] font-semibold ${
                tagFilter === null ? 'bg-accent text-btn-ink' : 'border border-line text-muted'
              }`}
            >
              Alle
            </button>
            {allTags.map((t) => (
              <button
                key={t}
                aria-pressed={tagFilter === t}
                onClick={() => setTagFilter(tagFilter === t ? null : t)}
                className={`min-h-11 rounded-full px-3 text-[12px] font-semibold ${
                  tagFilter === t ? 'bg-accent text-btn-ink' : 'border border-line text-muted'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        {boards && boards.length === 0 && (
          <p className="py-2 text-center text-[13px] text-muted">Noch keine gespeicherten Züge.</p>
        )}
        {boards && boards.length > 0 && visibleBoards.length === 0 && (
          <p className="py-2 text-center text-[13px] text-muted">
            Kein Zug mit diesem Tag — Filter oben zurücksetzen.
          </p>
        )}
        {visibleBoards.map((b) => (
          <Card key={b.id} className="p-3">
            {renameId === b.id ? (
              <div className="flex items-center gap-2">
                <input
                  value={renameVal}
                  onChange={(e) => setRenameVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') saveRename(b.id)
                  }}
                  aria-label="Neuer Name"
                  autoFocus
                  className="min-w-0 flex-1 rounded-lg border border-line bg-card-2 px-2 py-2 text-[14px] text-ink outline-none focus:border-accent"
                />
                <Button onClick={() => saveRename(b.id)} className="flex-none">
                  OK
                </Button>
              </div>
            ) : (
              <>
                <button className="flex w-full items-center gap-3 text-left" onClick={() => onLoad(b.id)}>
                  <BoardThumb board={b} />
                  <span className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 truncate font-display text-[14px] font-bold uppercase tracking-wide">
                      <span className="truncate">{b.title || 'Ohne Titel'}</span>
                      {b.id === currentId && <Badge tone="accent">Geöffnet</Badge>}
                    </p>
                    <p className="mt-0.5 text-[12px] text-muted">
                      {fmtStamp(b.updatedAt)} · {(b.steps ?? []).length || 1}{' '}
                      {((b.steps ?? []).length || 1) === 1 ? 'Schritt' : 'Schritte'} ·{' '}
                      {b.tokens.length} Figuren
                      {b.field === 'full' ? ' · ganzes Feld' : ''}
                    </p>
                  </span>
                </button>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {(b.tags ?? []).map((t) => (
                    <span
                      key={t}
                      className="inline-flex min-h-11 items-center gap-1 rounded-full bg-club-acc px-2.5 text-[11px] font-semibold text-club-acc-ink"
                    >
                      {t}
                      <button
                        aria-label={`Tag ${t} entfernen`}
                        className="px-0.5 font-bold"
                        onClick={() => void removeTag(b.id, t)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                  {tagEditId === b.id ? (
                    <form
                      className="flex items-center gap-1"
                      onSubmit={(e) => {
                        e.preventDefault()
                        void addTag(b.id)
                      }}
                    >
                      <input
                        value={tagVal}
                        onChange={(e) => setTagVal(e.target.value)}
                        onBlur={() => void addTag(b.id)}
                        aria-label="Neuer Tag"
                        placeholder="z.B. Angriff"
                        autoFocus
                        maxLength={24}
                        className="min-h-11 w-28 rounded-full border border-line bg-card-2 px-2.5 text-[12px] outline-none focus:border-accent"
                      />
                    </form>
                  ) : (
                    <button
                      className="min-h-11 rounded-full border border-dashed border-line px-2.5 text-[11px] font-semibold text-muted active:bg-accent-soft active:text-accent"
                      onClick={() => {
                        setTagEditId(b.id)
                        setTagVal('')
                      }}
                    >
                      + Tag
                    </button>
                  )}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    className="min-h-11 flex-1 rounded-lg bg-accent-soft px-2 text-[12px] font-semibold text-accent active:opacity-80"
                    onClick={() => onLoad(b.id)}
                  >
                    Laden
                  </button>
                  <button
                    className="min-h-11 flex-1 rounded-lg border border-line px-2 text-[12px] font-semibold text-ink active:bg-card-2"
                    onClick={() => {
                      setRenameId(b.id)
                      setRenameVal(b.title)
                      setConfirmId(null)
                    }}
                  >
                    Umbenennen
                  </button>
                  <button
                    className={`min-h-11 flex-1 rounded-lg px-2 text-[12px] font-semibold active:opacity-80 ${
                      confirmId === b.id
                        ? 'bg-crit text-white'
                        : 'bg-crit-soft text-crit'
                    }`}
                    onClick={() => {
                      if (confirmId === b.id) {
                        setConfirmId(null)
                        onDelete(b.id)
                      } else {
                        setConfirmId(b.id)
                      }
                    }}
                  >
                    {confirmId === b.id ? 'Wirklich löschen?' : 'Löschen'}
                  </button>
                </div>
              </>
            )}
          </Card>
        ))}
      </div>
    </Sheet>
  )
}


/* ---------- Mini-Vorschau eines Zugs (Thumbnail in "Meine Züge") ---------- */

function BoardThumb({ board }: { board: TacticsBoard }) {
  const half = board.field === 'half'
  const W = 64
  const H = half ? 64 : 96
  const mapX = (x: number) => 4 + x * (W - 8)
  const mapY = (y: number) => 4 + (half ? y / 0.5 : y) * (H - 8)
  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Vorschau: ${board.title || 'Ohne Titel'}`}
      className="shrink-0 rounded-lg"
      style={{ background: '#2f6bc4', border: '1px solid rgba(255,255,255,0.25)' }}
    >
      <rect x="4" y="4" width={W - 8} height={H - 8} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1" />
      {!half && <line x1="4" y1={H / 2} x2={W - 4} y2={H / 2} stroke="rgba(255,255,255,0.8)" strokeWidth="1" />}
      <path d={`M ${mapX(0.28)} 4 Q ${W / 2} ${mapY(0.14)} ${mapX(0.72)} 4`} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1" />
      {!half && (
        <path d={`M ${mapX(0.28)} ${H - 4} Q ${W / 2} ${H - (mapY(0.14) - 4)} ${mapX(0.72)} ${H - 4}`} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1" />
      )}
      {board.tokens.map((t) => (
        <circle
          key={t.id}
          cx={mapX(t.x)}
          cy={mapY(Math.min(t.y, half ? 0.5 : 1))}
          r={t.kind === 'ball' ? 2 : 2.6}
          fill={t.kind === 'own' ? '#ffffff' : t.kind === 'ball' ? '#ffc72c' : '#20242c'}
        />
      ))}
      {board.materials.map((m) => (
        <rect key={m.id} x={mapX(m.x) - 1.6} y={mapY(Math.min(m.y, half ? 0.5 : 1)) - 1.6} width="3.2" height="3.2" fill="#e8862e" />
      ))}
    </svg>
  )
}
