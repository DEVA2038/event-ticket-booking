import { defineConfig } from '@playwright/test'

// Starts a throw-away backend (fresh SQLite file, seeded admin + demo data) and the Vite dev server.
// Run with the backend virtualenv active so `python` resolves to it.
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://localhost:5173', screenshot: 'only-on-failure' },
  webServer: [
    {
      command: 'python scripts/e2e_server.py',
      cwd: '../backend',
      url: 'http://127.0.0.1:8000/api/health',
      reuseExistingServer: false,
      timeout: 90_000,
    },
    { command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
})
