import { chromium } from 'playwright-core'

const base = 'http://localhost:4173/taktikboard/'
const browser = await chromium.launch({
  executablePath: '/opt/pw-browsers/chromium',
  args: ['--no-sandbox'],
})
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
const page = await ctx.newPage()
page.on('pageerror', (e) => console.log('PAGEERROR:', e.message))

await page.goto(base, { waitUntil: 'networkidle' })
await page.waitForTimeout(900)

// Assistent-Wizard über Werkzeuge öffnen
await page.getByRole('button', { name: 'Werkzeuge', exact: true }).click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: /Spielzug planen \(Assistent\)/ }).click()
await page.waitForTimeout(400)
await page.getByRole('button', { name: 'Auslösungen' }).click()
await page.waitForTimeout(250)
await page.getByRole('button', { name: '6:0', exact: true }).click()
await page.waitForTimeout(350)
await page.screenshot({ path: 'shots/v5-wizard.png' })

// Ersten Vorschlag übernehmen
await page.getByRole('button', { name: 'Übernehmen' }).first().click()
await page.waitForTimeout(800)

// ✨ nächsten Schritt vorschlagen lassen
const anzahlVorher = await page.locator('[aria-label^="Schritt "]').count()
await page.getByRole('button', { name: 'Nächsten Schritt vom Assistenten vorschlagen lassen' }).click()
await page.waitForTimeout(900)
const anzahlNachher = await page.locator('[aria-label^="Schritt "]').count()
console.log('Schritt angehängt:', anzahlNachher === anzahlVorher + 1, { anzahlVorher, anzahlNachher })
await page.screenshot({ path: 'shots/v5-suggest.png' })

// "Anders" rotiert den Vorschlag
const text1 = await page.locator('[role="status"]').textContent()
await page.getByRole('button', { name: 'Anders' }).click()
await page.waitForTimeout(800)
const text2 = await page.locator('[role="status"]').textContent()
console.log('Anders liefert neuen Text:', text1 !== text2)

// Verwerfen entfernt den Schritt wieder
await page.getByRole('button', { name: 'Verwerfen' }).click()
await page.waitForTimeout(700)
const anzahlDanach = await page.locator('[aria-label^="Schritt "]').count()
console.log('Verwerfen räumt auf:', anzahlDanach === anzahlVorher, { anzahlDanach })

// Speicher-Status: Titel ändern → "Speichert" → "Gespeichert"
await page.getByLabel('Name des Spielzugs — antippen zum Umbenennen').fill('Mein Testzug')
await page.waitForTimeout(120)
const while_saving = await page.getByText('Speichert', { exact: true }).count()
await page.waitForTimeout(900)
const saved = await page.getByText('Gespeichert', { exact: true }).count()
console.log('Save-Status sichtbar:', { while_saving, saved })
await page.screenshot({ path: 'shots/v5-saved.png' })

await browser.close()
console.log('OK')
