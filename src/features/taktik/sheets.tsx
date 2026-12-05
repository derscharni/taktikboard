import { useEffect, useState } from 'react'
import { db } from '../../lib/db'
import type { FieldColors } from '../../lib/types'
import { FIELD_COLOR_PRESETS } from '../../lib/types'
import { Badge, Sheet } from '../../components/ui'
import { LIBRARY, LIBRARY_CATEGORIES, mirrored } from './library'
import type { LibraryCategory, LibraryEntry } from './library'
import { NEW_BOARD_OPTIONS } from './presets'
import type { NewBoardKind } from './presets'
import { IC_SPARK, Icon } from './icons'

/**
 * Die kleineren Sheets des Taktikboards. Jedes hält seinen eigenen
 * Eingabe-Zustand; nach außen gehen nur Callbacks.
 */

type SheetProps = { open: boolean; onClose: () => void }

/** Volltextsuche + Kategorie-Filter über die Spielzug-Bibliothek. */
export function filterLibrary(query: string, cat: LibraryCategory | null): LibraryEntry[] {
  const q = query.trim().toLowerCase()
  return LIBRARY.filter(
    (e) => (cat === null || e.kategorie === cat) && (q === '' || `${e.title} ${e.description}`.toLowerCase().includes(q)),
  )
}

export function LibrarySheet({ open, onClose, onPick }: SheetProps & { onPick: (e: LibraryEntry) => void }) {
  const [libQuery, setLibQuery] = useState('')
  const [libCat, setLibCat] = useState<LibraryCategory | null>(null)
  const hits = filterLibrary(libQuery, libCat)
  return (
    <Sheet open={open} onClose={onClose} title="Bibliothek">
      <div className="flex flex-col gap-2">
        <input
          value={libQuery}
          onChange={(e) => setLibQuery(e.target.value)}
          placeholder="Suchen … z.B. Kreuzung, 6:0, Gegenstoß"
          aria-label="Bibliothek durchsuchen"
          className="min-h-11 w-full rounded-xl border border-line bg-card-2 px-3 text-[14px] text-ink outline-none placeholder:text-muted focus:border-accent"
        />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Nach Kategorie filtern">
          <button
            aria-pressed={libCat === null}
            onClick={() => setLibCat(null)}
            className={`min-h-11 rounded-full px-3 text-[12px] font-semibold ${
              libCat === null ? 'bg-accent text-btn-ink' : 'border border-line text-muted'
            }`}
          >
            Alle
          </button>
          {LIBRARY_CATEGORIES.map((c) => (
            <button
              key={c}
              aria-pressed={libCat === c}
              onClick={() => setLibCat(libCat === c ? null : c)}
              className={`min-h-11 rounded-full px-3 text-[12px] font-semibold ${
                libCat === c ? 'bg-accent text-btn-ink' : 'border border-line text-muted'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        {hits.map((e) => (
          <button
            key={e.id}
            onClick={() => onPick(e)}
            className="rounded-xl border border-line bg-card-2 px-3 py-3 text-left active:border-accent"
          >
            <p className="flex items-center gap-2 font-display text-[14px] font-bold uppercase tracking-wide text-ink">
              {e.title}
              <Badge tone="accent">{e.kategorie}</Badge>
              {e.field === 'full' && <Badge tone="neutral">Ganzes Feld</Badge>}
            </p>
            <p className="mt-0.5 text-[12px] leading-snug text-muted">{e.description}</p>
          </button>
        ))}
        {hits.length === 0 && (
          <p className="py-2 text-center text-[13px] text-muted">
            Nichts gefunden — Suchbegriff oder Filter anpassen.
          </p>
        )}
      </div>
    </Sheet>
  )
}

export function FieldColorsSheet({ open, onClose, fieldColors }: SheetProps & { fieldColors: FieldColors }) {
  return (
    <Sheet open={open} onClose={onClose} title="Feldfarben">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Farb-Vorlagen">
          {FIELD_COLOR_PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => void db.settings.update('app', { fieldColors: p.colors })}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-[12px] font-semibold text-ink active:border-accent"
            >
              <span className="flex h-5 w-8 overflow-hidden rounded" aria-hidden="true">
                <span className="flex-1" style={{ background: p.colors.court }} />
                <span className="flex-1" style={{ background: p.colors.area }} />
              </span>
              {p.label}
            </button>
          ))}
        </div>
        {(
          [
            ['court', 'Spielfläche'],
            ['area', 'Torraum'],
            ['lines', 'Linien'],
          ] as [keyof FieldColors, string][]
        ).map(([key, label]) => (
          <label key={key} className="flex items-center justify-between gap-3">
            <span className="text-[13px] font-semibold text-ink">{label}</span>
            <span className="flex items-center gap-2">
              <span className="text-[12px] uppercase tabular-nums text-muted">{fieldColors[key]}</span>
              <input
                type="color"
                value={fieldColors[key]}
                onChange={(e) =>
                  void db.settings.update('app', {
                    fieldColors: { ...fieldColors, [key]: e.target.value },
                  })
                }
                aria-label={`Farbe für ${label}`}
                className="h-11 w-16 cursor-pointer rounded-lg border border-line bg-card-2"
              />
            </span>
          </label>
        ))}
        <p className="text-[11.5px] text-muted">
          Gilt für alle Züge auf diesem Gerät. Vorlagen oben setzen alle drei Farben auf einmal.
        </p>
      </div>
    </Sheet>
  )
}

/** Geführtes Planen: Ziel → (Abwehr) → Vorschläge aus der Bibliothek. */
export function PlannerSheet({ open, onClose, onPick }: SheetProps & { onPick: (e: LibraryEntry) => void }) {
  const [asZiel, setAsZiel] = useState<LibraryCategory | null>(null)
  const [asAbwehr, setAsAbwehr] = useState<string | null>(null)
  // Jeder Einstieg startet frisch
  useEffect(() => {
    if (open) {
      setAsZiel(null)
      setAsAbwehr(null)
    }
  }, [open])
  return (
    <Sheet open={open} onClose={onClose} title="Spielzug planen">
      {(() => {
        const needsAbwehr = asZiel === 'Angriff' || asZiel === 'Auslösungen'
        const wanted = asAbwehr && asAbwehr !== 'Egal' ? asAbwehr : null
        let proposals = LIBRARY.filter((e) => e.kategorie === asZiel)
        if (wanted) {
          const hits = proposals.filter((e) => `${e.title} ${e.description}`.includes(wanted))
          if (hits.length > 0) proposals = hits
        }
        proposals = proposals.slice(0, 5)
        const showProposals = asZiel !== null && (!needsAbwehr || asAbwehr !== null)
        const chip = (label: string, pressed: boolean, onClick: () => void) => (
          <button
            key={label}
            aria-pressed={pressed}
            onClick={onClick}
            className={`min-h-11 rounded-full px-3 text-[12px] font-semibold ${
              pressed ? 'bg-accent text-btn-ink' : 'border border-line text-ink'
            }`}
          >
            {label}
          </button>
        )
        return (
          <div className="flex flex-col gap-3">
            <p className="-mt-1 text-[12.5px] leading-snug text-muted">
              Der Assistent stellt dir einen passenden Zug zusammen. Danach verfeinerst du ihn
              Schritt für Schritt — ✨ in der Schritt-Leiste schlägt jeweils den nächsten Schritt vor.
            </p>
            <p className="px-1 font-display text-[11px] font-bold uppercase tracking-wide text-muted">
              1 · Was willst du planen?
            </p>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Ziel wählen">
              {LIBRARY_CATEGORIES.map((c) =>
                chip(c, asZiel === c, () => {
                  setAsZiel(c)
                  setAsAbwehr(null)
                }),
              )}
            </div>
            {asZiel !== null && needsAbwehr && (
              <>
                <p className="px-1 font-display text-[11px] font-bold uppercase tracking-wide text-muted">
                  2 · Gegen welche Abwehr?
                </p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Abwehr wählen">
                  {['6:0', '5:1', '3:2:1', 'Egal'].map((a) => chip(a, asAbwehr === a, () => setAsAbwehr(a)))}
                </div>
              </>
            )}
            {showProposals && (
              <>
                <p className="px-1 font-display text-[11px] font-bold uppercase tracking-wide text-muted">
                  {needsAbwehr ? '3' : '2'} · Mein Vorschlag — übernehmen und anpassen
                </p>
                {proposals.map((e) => (
                  <div key={e.id} className="rounded-xl border border-line bg-card-2 px-3 py-3">
                    <p className="flex items-center gap-2 font-display text-[14px] font-bold uppercase tracking-wide text-ink">
                      {e.title}
                      <Badge tone="accent">{e.kategorie}</Badge>
                    </p>
                    <p className="mt-0.5 text-[12px] leading-snug text-muted">{e.description}</p>
                    <div className="mt-2 flex gap-2">
                      <button
                        onClick={() => onPick(e)}
                        className="min-h-11 flex-1 rounded-lg bg-accent px-2 text-[12px] font-bold uppercase tracking-wide text-btn-ink active:opacity-85"
                      >
                        Übernehmen
                      </button>
                      <button
                        onClick={() =>
                          onPick(mirrored(e, `${e.id}-as-spiegel`, `${e.title} — Gegenseite`))
                        }
                        className="min-h-11 flex-1 rounded-lg border border-line bg-card px-2 text-[12px] font-semibold text-ink active:border-accent"
                      >
                        Gespiegelt
                      </button>
                    </div>
                  </div>
                ))}
                {proposals.length === 0 && (
                  <p className="py-1 text-center text-[13px] text-muted">
                    Dazu habe ich noch nichts Passendes — starte leer oder stöbere in der Bibliothek.
                  </p>
                )}
              </>
            )}
          </div>
        )
      })()}
    </Sheet>
  )
}

export function NewBoardSheet({
  open,
  onClose,
  onPlanner,
  onCreate,
}: SheetProps & { onPlanner: () => void; onCreate: (kind: NewBoardKind) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Neuer Zug">
      <div className="flex flex-col gap-2">
        <button
          onClick={onPlanner}
          className="rounded-xl border border-accent/60 bg-accent-soft px-3 py-3 text-left active:opacity-85"
        >
          <p className="flex items-center gap-2 font-display text-[14px] font-bold uppercase tracking-wide text-accent">
            <Icon d={IC_SPARK} className="h-4.5 w-4.5" /> Mit Assistent planen
          </p>
          <p className="mt-0.5 text-[12px] text-muted">
            Ziel und Abwehr wählen — der Assistent stellt dir einen passenden Zug zusammen.
          </p>
        </button>
        {NEW_BOARD_OPTIONS.map((o) => (
          <button
            key={o.kind}
            onClick={() => onCreate(o.kind)}
            className="rounded-xl border border-line bg-card-2 px-3 py-3 text-left active:border-accent"
          >
            <p className="font-display text-[14px] font-bold uppercase tracking-wide text-ink">
              {o.title}
            </p>
            <p className="mt-0.5 text-[12px] text-muted">{o.sub}</p>
          </button>
        ))}
      </div>
    </Sheet>
  )
}
