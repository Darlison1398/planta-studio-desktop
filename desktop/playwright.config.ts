import { defineConfig, devices } from '@playwright/test';

/**
 * Testes de ponta a ponta: o frontend real num Chromium, cobrindo o que os testes
 * unitários não alcançam (canvas Konva, gestos de mouse e teclado).
 * Reaproveita o servidor do `npm run dev` se já estiver rodando.
 *
 * O @playwright/test está fixado em 1.65.2, que usa o Chromium já instalado (revisão 1255).
 * Ao atualizar a versão, rode `npx playwright install chromium`.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:1420',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:1420',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
