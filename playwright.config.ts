import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    // Todo e2e corre con movimiento reducido: las animaciones CSS colapsan y Geeky muestra poses
    // quietas. Llega también a los contextos creados a mano con browser.newContext(devices["Pixel 7"]).
    reducedMotion: "reduce",
  },
  // El proyecto de escritorio ejecuta el flujo; los contextos móviles (Pixel 7)
  // de participantes se crean dentro de la prueba con devices["Pixel 7"].
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npx vite --port 5173",
    url: "http://localhost:5173",
    reuseExistingServer: true,
  },
});
