import { Buffer } from 'node:buffer'

/** Record diagnostic paint and raster work separately from the untraced scrolling workload. */
export async function beginRenderingTrace(cdp) {
  await cdp.send('Tracing.start', {
    categories: 'devtools.timeline,disabled-by-default-devtools.timeline,cc',
    transferMode: 'ReturnAsStream',
  })
  return async () => {
    const complete = new Promise((resolve) => cdp.once('Tracing.tracingComplete', resolve))
    await cdp.send('Tracing.end')
    const { stream, dataLossOccurred } = await complete
    if (!stream || dataLossOccurred) throw new Error('Chromium did not return a complete rendering trace')
    const chunks = []
    try {
      let eof = false
      while (!eof) {
        const result = await cdp.send('IO.read', { handle: stream })
        chunks.push(Buffer.from(result.data, result.base64Encoded ? 'base64' : 'utf8'))
        eof = result.eof
      }
    } finally {
      await cdp.send('IO.close', { handle: stream })
    }
    return renderingMetrics(JSON.parse(Buffer.concat(chunks).toString('utf8')).traceEvents)
  }
}

export function renderingMetrics(events) {
  const stages = {
    paint: ['Paint'],
    prePaint: ['PrePaint'],
    raster: ['RasterTask'],
    layerize: ['Layerize'],
    composite: ['CompositeLayers'],
  }
  return Object.fromEntries(
    Object.entries(stages).map(([stage, names]) => {
      const matches = events.filter((event) => event.ph === 'X' && names.includes(event.name) && typeof event.dur === 'number')
      return [stage, { events: matches.length, durationMs: matches.length ? matches.reduce((sum, event) => sum + event.dur, 0) / 1000 : null }]
    }),
  )
}
