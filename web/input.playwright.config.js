import { defineConfig } from '@playwright/test'

// Keep the input suite independent of the application server and database.
process.env.TEST_ORIGIN = 'http://localhost:5197'

export default defineConfig({
  testDir:'e2e',
  testMatch:'keyboard.spec.js',
  use:{
    serviceWorkers:'block',
    launchOptions:{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}
  },
  webServer:{
    command:'vite --host localhost --port 5197 --strictPort',
    url:process.env.TEST_ORIGIN,
    reuseExistingServer:false
  }
})
