import { join } from 'node:path'
import { runnerImport } from 'vite'
import { blocks, targets, type BlockSource, type Framework } from '../../../../apps/ui/src/blocks/catalog.ts'
import type { BlockEntry } from '../src/registry-types.ts'

// Run the site's own exporter, including its ?raw templates. Only ship the file inventory.
export async function buildBlocks(uiRoot: string, docsBase: string): Promise<Record<string, BlockEntry>> {
  const entries: Record<string, BlockEntry> = {}
  for (const { components, ...block } of blocks) {
    const { module } = await runnerImport<{ sourceFor(target: Framework): BlockSource }>(join(uiRoot, 'blocks', block.id, 'source.ts'), { configFile: false })
    const docsUrl = `${docsBase}/blocks/${block.id}/`
    const sources: BlockEntry['sources'] = {}
    for (const framework of targets) {
      const { files, version } = module.sourceFor(framework)
      sources[framework] = {
        url: `${docsUrl}${framework}.json`,
        version,
        files: files.map(({ filename, revision }) => ({ filename, revision })),
      }
    }
    entries[block.id] = { ...block, docsUrl, tags: components.map((id) => 'c2-' + id), sources }
  }
  return entries
}
