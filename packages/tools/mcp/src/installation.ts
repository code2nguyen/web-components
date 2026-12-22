import { z } from 'zod'

// Installed manifests are project input. Only package names, never arbitrary command text,
// are interpolated into the suggested npm invocation.
const packages = z.record(z.string().regex(/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/), z.string())
export const entryPeers = z.object({
  required: packages.describe('Peers needed to import this entry, including its static dependencies.'),
  lazy: packages.describe('Peers reached through dynamic imports. Install the engines used by your features.'),
  types: packages.describe('Additional peers referenced by the TypeScript declarations. May overlap lazy engines.'),
})
export type EntryPeers = z.infer<typeof entryPeers>

export function installCommand(peers: EntryPeers) {
  return ['npm install @c2n/components', ...Object.keys(peers.required)].join(' ')
}
