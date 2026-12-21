import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { brotliCompressSync, gzipSync } from 'node:zlib'

export async function bundleSizes(dist, implementation) {
  const manifest = JSON.parse(await readFile(resolve(dist, '.vite/manifest.json'), 'utf8'))
  const roots = [implementation.entry]
  function reachable(includeDynamic) {
    const visited = new Set()
    const files = new Set()
    function visit(key) {
      if (visited.has(key)) return
      visited.add(key)
      const entry = manifest[key]
      if (!entry) throw new Error(`Missing Vite manifest entry: ${key}`)
      for (const file of [entry.file, ...(entry.css ?? [])]) {
        if (/\.(?:js|css)$/.test(file)) files.add(file)
      }
      for (const dependency of entry.imports ?? []) visit(dependency)
      if (includeDynamic) for (const dependency of entry.dynamicImports ?? []) visit(dependency)
    }
    for (const root of roots) visit(root)
    return files
  }
  async function measure(files) {
    const totals = { js: { raw: 0, gzip: 0, brotli: 0 }, css: { raw: 0, gzip: 0, brotli: 0 }, files: [...files].sort() }
    for (const file of files) {
      const data = await readFile(resolve(dist, file))
      const type = file.endsWith('.css') ? 'css' : 'js'
      totals[type].raw += data.length
      totals[type].gzip += gzipSync(data).length
      totals[type].brotli += brotliCompressSync(data).length
    }
    return totals
  }
  return { initial: await measure(reachable(false)), total: await measure(reachable(true)) }
}

export function distribution(values) {
  const sorted = values.filter((value) => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b)
  if (!sorted.length) return null
  const middle = Math.floor(sorted.length / 2)
  return {
    median: sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2,
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
    min: sorted[0],
    max: sorted.at(-1),
  }
}

function summarizeObject(samples) {
  const first = samples.find((sample) => sample != null)
  if (!first) return null
  return Object.fromEntries(
    Object.keys(first)
      .filter((key) => !Array.isArray(first[key]))
      .map((key) => {
        const values = samples.map((sample) => sample?.[key])
        return [key, typeof first[key] === 'object' && first[key] !== null ? summarizeObject(values) : distribution(values)]
      }),
  )
}

export function summarize(samples) {
  const data = samples.map(({ startupMs, steps, memory }) => ({
    startupMs,
    steps,
    memory: Object.fromEntries(
      Object.entries(memory).map(([stage, value]) => [
        stage,
        {
          ...value,
          heapDeltaBytes: value.heapBytes - memory.baseline.heapBytes,
          rssDeltaBytes: value.rssBytes == null || memory.baseline.rssBytes == null ? null : value.rssBytes - memory.baseline.rssBytes,
        },
      ]),
    ),
    totalCpuMs: Object.values(steps).reduce((sum, step) => sum + step.processCpuMs, 0),
    totalTaskMs: Object.values(steps).reduce((sum, step) => sum + step.taskMs, 0),
  }))
  return summarizeObject(data)
}
