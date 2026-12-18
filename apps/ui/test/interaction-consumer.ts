import type { Page, TestInfo } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'vite'

export async function openConsumer(page: Page, info: TestInfo, html: string) {
  // Keep the generated index.html outside Astro's file watcher during parallel dev-server tests.
  const root = info.outputPath('node_modules', 'consumer')
  await mkdir(root, { recursive: true })
  await writeFile(join(root, 'index.html'), html)
  await build({ root, configFile: false, logLevel: 'error' })
  await page.route('http://consumer.test/**', (route) => {
    const path = new URL(route.request().url()).pathname
    return route.fulfill({ path: join(root, 'dist', path === '/' ? 'index.html' : path) })
  })
  await page.goto('http://consumer.test/')
}
