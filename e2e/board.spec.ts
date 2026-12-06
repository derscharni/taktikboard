import { test, expect } from '@playwright/test'
import { boardRect, openBoard, orbitTransform, tokenPositions } from './helpers'

/**
 * Anforderungen ans Taktikboard als prüfbare Bedingungen.
 * Die Uhr ist eingefroren: page.clock.runFor(ms) spult Animationen exakt vor.
 */

const STEP_NAV_MS = 450 // TaktikScreen: Dauer der Schritt-Navigation
const SEGMENT_MS = 1400 // TaktikScreen: Dauer eines Übergangs beim Abspielen

test('App startet ohne Laufzeitfehler und zeigt Figuren', async ({ page }) => {
  const errors = await openBoard(page)
  expect(Object.keys(await tokenPositions(page)).length).toBeGreaterThan(0)
  expect(errors).toEqual([])
})

test('Schritt-Wechsel gleitet: Mitte liegt auf halber Strecke, Ende exakt am Ziel', async ({ page }) => {
  const errors = await openBoard(page)
  const start = await tokenPositions(page)

  // Ziel ermitteln: einmal komplett durchlaufen lassen und zurück
  await page.getByRole('button', { name: /^Schritt 2/ }).click()
  await page.clock.runFor(STEP_NAV_MS + 100)
  const end = await tokenPositions(page)
  await page.getByRole('button', { name: /^Schritt 1/ }).click()
  await page.clock.runFor(STEP_NAV_MS + 100)
  expect(await tokenPositions(page)).toEqual(start)

  const moving = Object.keys(start).filter(
    (id) => Math.hypot(end[id].x - start[id].x, end[id].y - start[id].y) > 0.5,
  )
  expect(moving.length, 'mindestens eine Figur bewegt sich zwischen Schritt 1 und 2').toBeGreaterThan(0)

  // Halbzeit: easeInOut(0.5) = 0.5 → halbe Strecke (Toleranz: ein Frame)
  await page.getByRole('button', { name: /^Schritt 2/ }).click()
  await page.clock.runFor(STEP_NAV_MS / 2)
  const mid = await tokenPositions(page)
  for (const id of moving) {
    const dist = Math.hypot(end[id].x - start[id].x, end[id].y - start[id].y)
    const done = Math.hypot(mid[id].x - start[id].x, mid[id].y - start[id].y) / dist
    expect(done, `Figur ${id} bei Halbzeit`).toBeGreaterThan(0.4)
    expect(done, `Figur ${id} bei Halbzeit`).toBeLessThan(0.6)
  }

  await page.clock.runFor(STEP_NAV_MS)
  expect(await tokenPositions(page)).toEqual(end)
  expect(errors).toEqual([])
})

test('Abspielen läuft alle Schritte durch und endet auf dem letzten', async ({ page }) => {
  await openBoard(page)
  const stepCount = await page.getByRole('button', { name: /^Schritt \d+( \(aktiv\))?$/ }).count()
  test.skip(stepCount < 2, 'Start-Zug hat weniger als zwei Schritte')

  await page.getByRole('button', { name: /^Spielzug abspielen/ }).click()
  await expect(page.getByRole('button', { name: 'Abspielen stoppen' })).toBeVisible()
  await page.clock.runFor((stepCount - 1) * SEGMENT_MS + 200)
  await expect(page.getByRole('button', { name: /^Spielzug abspielen/ })).toBeVisible()
  await expect(page.getByRole('button', { name: `Schritt ${stepCount} (aktiv)` })).toBeVisible()
})

test.describe('3D-Diorama', () => {
  test.beforeEach(async ({ page }) => {
    await openBoard(page)
    await page.getByRole('button', { name: '3D-Diorama-Ansicht umschalten' }).click()
    await page.clock.runFor(400)
  })

  test('Ziehen dreht und kippt, Neigung bleibt in Grenzen', async ({ page }) => {
    const before = await orbitTransform(page)
    expect(before).toEqual({ zoom: 1, rx: 52, rz: 0 })

    const area = page.getByRole('application', { name: /3D-Ansicht/ })
    const r = (await area.boundingBox())!
    const cx = r.x + r.width / 2
    const cy = r.y + r.height / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 100, cy + 60, { steps: 5 })
    await page.mouse.up()

    const after = await orbitTransform(page)
    expect(after.rz).toBeCloseTo(40, 0) // 100 px × 0.4
    expect(after.rx).toBeCloseTo(34, 0) // 52 − 60 px × 0.3

    // Weit nach oben ziehen: Neigung stößt an die Obergrenze
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx, cy - 1000, { steps: 10 })
    await page.mouse.up()
    expect((await orbitTransform(page)).rx).toBe(85)

    await page.getByRole('button', { name: '3D-Ansicht zurücksetzen' }).click()
    expect(await orbitTransform(page)).toEqual({ zoom: 1, rx: 52, rz: 0 })
  })

  test('Seite scrollt in 3D nicht mit, in 2D wieder schon', async ({ page }) => {
    const scroller = () =>
      page.evaluate(() => {
        const s = document.getElementById('app-scroll')!
        return { overflow: getComputedStyle(s).overflowY, top: s.scrollTop }
      })
    const before = await scroller()
    expect(before.overflow).toBe('hidden')

    // Drag + Mausrad über dem Board bewegen die Seite nicht
    const area = page.getByRole('application', { name: /3D-Ansicht/ })
    const r = (await area.boundingBox())!
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    await page.mouse.down()
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2 - 120, { steps: 10 })
    await page.mouse.up()
    await page.mouse.wheel(0, 240)
    await page.clock.runFor(300)
    expect((await scroller()).top).toBe(before.top)

    await page.getByRole('button', { name: '2D · Bearbeiten' }).click()
    await page.clock.runFor(400)
    expect((await scroller()).overflow).not.toBe('hidden')
  })

  test('Mausrad zoomt', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Mausrad nur am Desktop')
    const area = page.getByRole('application', { name: /3D-Ansicht/ })
    const r = (await area.boundingBox())!
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2)
    await page.mouse.wheel(0, -100)
    expect((await orbitTransform(page)).zoom).toBeCloseTo(1.08, 2)
    await page.mouse.wheel(0, 100)
    await page.mouse.wheel(0, 100)
    expect((await orbitTransform(page)).zoom).toBeCloseTo(1.08 * 0.92 * 0.92, 2)
  })
})

const PHONES = [
  { name: 'Pixel 7', width: 412, height: 839 },
  { name: 'iPhone 14', width: 390, height: 844 },
  { name: 'iPhone SE', width: 375, height: 667 },
]

test.describe('Mobil-Layout', () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, 'nur Handy-Viewport'))

  for (const phone of PHONES) {
    for (const mode of ['2D', '3D'] as const) {
      test(`${phone.name} ${mode}: Board ≥ 2/3 der Höhe, Abspielen sichtbar`, async ({ page }) => {
        await page.setViewportSize({ width: phone.width, height: phone.height })
        await openBoard(page)
        if (mode === '3D') {
          await page.getByRole('button', { name: '3D-Diorama-Ansicht umschalten' }).click()
          await page.clock.runFor(400)
        }
        const r = await boardRect(page)
        expect(r.height / phone.height, 'Anteil Board an der Bildschirmhöhe').toBeGreaterThanOrEqual(2 / 3)
        const play = (await page.getByRole('button', { name: /^Spielzug abspielen/ }).boundingBox())!
        expect(play.y + play.height, 'Abspielen-Knopf ganz im Bild').toBeLessThanOrEqual(phone.height)
      })
    }
  }
})
