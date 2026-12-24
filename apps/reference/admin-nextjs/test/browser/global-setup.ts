import { execFileSync } from 'node:child_process'

/** Empties and seeds the test database, in Node itself: the scripts are not made for Playwright's loader. */
export default function globalSetup() {
  execFileSync('node', ['test/browser/reset.ts'], { stdio: 'inherit' })
}
