import type { StudioManifest } from './manifest-declaration-item'

export const componentManifests: Record<string, StudioManifest> = {}
const loaded = new Map<string, Promise<void>>()

/** A successful response is reused for every example using this tag; a failed request can be retried. */
export function loadStudioManifest(tag: string): Promise<void> {
  const existing = loaded.get(tag)
  if (existing) return existing
  const request = fetch(`${import.meta.env.BASE_URL}/studio-manifests/${encodeURIComponent(tag)}.json`)
    .then(async (response) => {
      if (!response.ok) throw new Error(`Could not load studio manifest for ${tag}: ${response.status}`)
      Object.assign(componentManifests, await response.json())
    })
    .catch((error) => {
      loaded.delete(tag)
      throw error
    })
  loaded.set(tag, request)
  return request
}
