import { defineConfig, devices } from '@playwright/test'

/**
 * E2E-Suite: prüft die Anforderungen ans Board im echten Browser.
 * Zeit ist in den Tests eingefroren (page.clock) — Animationen werden
 * exakt vorgespult statt per Wartezeit geschätzt.
 *
 * Lokal mit eigenem Chromium: PW_CHROMIUM_PATH=/pfad/zu/chromium npm run e2e
 */
const executablePath = process.env.PW_CHROMIUM_PATH || undefined

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173/',
    trace: 'retain-on-failure',
    launchOptions: executablePath ? { executablePath, args: ['--no-sandbox'] } : undefined,
  },
  projects: [
    { name: 'mobil', use: { ...devices['Pixel 7'], defaultBrowserType: 'chromium' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
