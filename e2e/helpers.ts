import { expect, type Page } from '@playwright/test'

export type Pos = { x: number; y: number }

/** Startet die App mit eingefrorener Uhr und sammelt Laufzeitfehler. */
export async function openBoard(page: Page): Promise<string[]> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install()
  await page.goto('/')
  await page.clock.runFor(500)
  await expect(page.locator('[data-tok]').first()).toBeVisible()
  return errors
}

/** SVG-Positionen aller Figuren (aus dem transform-Attribut). */
export async function tokenPositions(page: Page): Promise<Record<string, Pos>> {
  return page.evaluate(() => {
    const out: Record<string, { x: number; y: number }> = {}
    for (const el of document.querySelectorAll('[data-tok]')) {
      const m = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(el.getAttribute('transform') ?? '')
      if (m) out[el.getAttribute('data-tok')!] = { x: +m[1], y: +m[2] }
    }
    return out
  })
}

/** Rechteck der Board-Kachel (Feld inkl. Rand). */
export async function boardRect(page: Page) {
  return page
    .locator('[data-tok]')
    .first()
    .evaluate((el) => {
      let n: Element | null = el
      while (n && !(n instanceof HTMLDivElement && n.classList.contains('rounded-2xl'))) n = n.parentElement
      return n!.getBoundingClientRect().toJSON() as { width: number; height: number; top: number }
    })
}

/** transform der 3D-Feldebene, z.B. "scale(1) rotateX(52deg) rotateZ(0deg)". */
export async function orbitTransform(page: Page) {
  const t = await page
    .locator('[style*="rotateX("][style*="scale("]')
    .first()
    .evaluate((el) => (el as HTMLElement).style.transform)
  const num = (re: RegExp) => Number(re.exec(t)?.[1])
  return { zoom: num(/scale\(([-\d.]+)\)/), rx: num(/rotateX\(([-\d.]+)deg\)/), rz: num(/rotateZ\(([-\d.]+)deg\)/) }
}
