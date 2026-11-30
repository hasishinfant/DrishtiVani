import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FAKE_VIDEO_FIXTURE = path.resolve(__dirname, 'tests/fixtures/synthetic_camera.y4m');
const FAKE_AUDIO_FIXTURE = path.resolve(__dirname, 'tests/fixtures/synthetic_mic.wav');

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  expect: {
    timeout: 12_000,
  },
  fullyParallel: false,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium-fake-media',
      use: {
        ...devices['Pixel 7'],
        launchOptions: {
          args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            `--use-file-for-fake-video-capture=${FAKE_VIDEO_FIXTURE}`,
            `--use-file-for-fake-audio-capture=${FAKE_AUDIO_FIXTURE}`,
          ],
        },
      },
    },
  ],
  webServer: [
    {
      command: 'npx wrangler dev --config worker/wrangler.toml --port 8787',
      url: 'http://127.0.0.1:8787/api/health',
      reuseExistingServer: true,
      timeout: 30_000,
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5173',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
});
