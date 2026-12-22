import { defineConfig, devices } from '@playwright/test'

// End-to-end tests: the built site and the real backend, with the fake ASR and LLM providers and
// Chrome's fake microphone. No API keys, no database, no downloaded browsers.
//
// Browser: the Chrome already installed on the machine (`channel: 'chrome'`), or the binary in
// CHROME_PATH when set. Ports: E2E_WEB_PORT (default 4173) and E2E_API_PORT (default 8765).

const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 4173)
const API_PORT = Number(process.env.E2E_API_PORT ?? 8765)
// 127.0.0.1 rather than localhost, so the page's origin (allowed by CORS) is the same everywhere.
const WEB_URL = `http://127.0.0.1:${WEB_PORT}`
const API_URL = `http://127.0.0.1:${API_PORT}`
// Sign-in is on in the built site; e2e/auth.spec.ts answers for Supabase, so nothing leaves the machine.
const SUPABASE_URL = 'http://supabase.test'
const CI = Boolean(process.env.CI)

// Chrome's fake microphone plays a steady tone and grants permission without a prompt. The fake
// ASR ignores what it hears and plays a scripted transcript paced by the amount of audio.
const browser = {
  ...(process.env.CHROME_PATH ? {} : { channel: 'chrome' }),
  launchOptions: {
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
  },
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // Each test streams microphone audio in real time: more browsers at once slow the audio down and
  // the recordings time out, even on a fast machine.
  workers: 2,
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    permissions: ['microphone'],
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        ...browser,
      },
    },
    {
      name: 'mobile',
      // Pixel 7 is a Chromium device profile: phone viewport, touch, mobile user agent.
      use: {
        ...devices['Pixel 7'],
        ...browser,
      },
    },
  ],
  webServer: [
    {
      // Without SUPABASE_URL the backend ignores tokens, so made-up ones work here.
      command: `uv run uvicorn app.main:app --host 127.0.0.1 --port ${API_PORT}`,
      cwd: '../backend',
      url: `${API_URL}/health`,
      reuseExistingServer: !CI,
      timeout: 120_000,
      env: {
        ASR_ENABLED: 'fake',
        LLM_ENABLED: 'fake',
        SUPABASE_URL: '',
        DATABASE_URL: '',
        CORS_ORIGINS: WEB_URL,
        LOG_FORMAT: 'console',
        LOG_LEVEL: 'WARNING',
      },
    },
    {
      command: `npx vite build && npx vite preview --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      url: WEB_URL,
      reuseExistingServer: !CI,
      timeout: 120_000,
      env: {
        VITE_API_URL: API_URL,
        VITE_SUPABASE_URL: SUPABASE_URL,
        VITE_SUPABASE_PUBLISHABLE_KEY: 'test-key',
      },
    },
  ],
})
