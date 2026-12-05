# Taktikboard

Eigenständiges Handball-Taktikboard, ausgekoppelt aus dem
[Handball Manager](https://github.com/derscharni/handballmanager).

Spielzüge auf dem Handballfeld aufbauen (Ganz-/Halbfeld, Abwehr ein-/
ausblenden, Trainingsmaterial), Laufwege per Drag aufzeichnen und
synchron animiert abspielen. Gespeicherte Züge bleiben lokal auf dem
Gerät (IndexedDB) und lassen sich über Tags ordnen.

Local-First-PWA — kein Backend, keine Anmeldung. Vereinsfarben sind aus
zwei Hex-Werten frei konfigurierbar (`src/lib/clubColors.ts`), Standard
ist Königsblau/Gelb.

## Entwicklung

```bash
npm install
npm run dev
```

## Tests & Build

```bash
npm test -- --run   # Unit-Tests (Vitest)
npm run e2e         # Browser-Tests (Playwright, baut und startet die Vorschau selbst)
npm run build
```

Die E2E-Suite in `e2e/` prüft die Anforderungen ans Board im echten Browser
(Handy- und Desktop-Viewport): Schritt-Animation, Abspielen, 3D-Drehen/Kippen/
Zoomen, Scroll-Sperre in 3D und die Board-Größe am Handy. Die Uhr ist dabei
eingefroren (`page.clock`), Animationen werden exakt vorgespult statt per
Wartezeit geschätzt. Bekannte Lücken stehen als `test.fail()` drin und melden
sich, sobald sie behoben sind.

Erstmalig: `npx playwright install chromium`. Mit eigenem Chromium:
`PW_CHROMIUM_PATH=/pfad/zu/chromium npm run e2e`.

## Aufbau `src/features/taktik/`

| Datei | Inhalt |
|---|---|
| `TaktikScreen.tsx` | Hauptscreen: Zustand, Board-Mutationen, Layout |
| `useTokenAnimation.ts` | Figuren-Animation direkt am DOM (eine Frame-Schleife) |
| `useOrbit.ts` | 3D-Kamera: Drehen, Kippen, Zoomen (reine Funktionen + Hook) |
| `Diorama3D.tsx` | 3D-Sockel und aufrechte Figuren (CSS-3D) |
| `BoardsSheet.tsx` | „Meine Züge“ mit Mini-Vorschau |
| `sheets.tsx` | Bibliothek, Feldfarben, Planer, Neuer Zug |
| `icons.tsx` | Icons und Chip-Button |
| `Court.tsx` | Feld als SVG |

Deployment läuft automatisch bei jedem Push auf `main` via GitHub
Actions nach GitHub Pages.
