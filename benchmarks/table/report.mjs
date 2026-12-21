const median = (distribution) => distribution?.median
const fmt = (value, digits = 1) => (value == null ? '—' : value.toFixed(digits))
const mib = (bytes) => (bytes == null ? '—' : fmt(bytes / 1024 ** 2))
const kib = (bytes) => fmt(bytes / 1024, 1)
const stageNames = {
  mount: 'Mount',
  scroll: '5 vertical jumps',
  renderScroll: 'Continuous vertical scroll',
  paintScroll: 'Traced vertical jumps',
  horizontalScroll: '4 horizontal jumps',
  renderHorizontal: 'Continuous horizontal scroll',
  paintHorizontal: 'Traced horizontal jumps',
  sort: 'Sort',
  filter: 'Filter',
  transactions: '25 individual transactions',
  transactionBatch: '25 updates in one transaction',
  destroy: 'Destroy',
}

export function markdown(report) {
  const lines = [
    `# ${report.component} benchmark`,
    '',
    `Run at ${report.timestamp} · commit \`${report.environment.commit}\`${report.environment.dirty ? ' (working tree has changes)' : ''}`,
    '',
    `Status: ${report.status}${report.error ? ` — ${report.error}` : ''}`,
    '',
    `${report.environment.os} ${report.environment.arch}, ${report.environment.cpu}, ${report.environment.cores} logical CPUs, ${mib(report.environment.memoryBytes)} MiB RAM. Chromium ${report.environment.browser}, Node ${report.environment.node}.`,
    '',
    `${report.samples} measured samples per implementation and scenario, ${report.warmups} discarded warmups, ${report.environment.viewport.width} × ${report.environment.viewport.height} viewport, CPU slowdown ${report.environment.cpuRate ?? 1}×. Values are medians. Raw samples, min/max and p95 are in the JSON report.`,
    '',
    'Measurement protocol 2 captures renderer and browser CPU, and ends each rendering trace, before collecting end-of-step DOM statistics.',
    '',
    '## Production bundle size (KiB)',
    '',
    '| Implementation | Initial JS raw | Initial CSS raw | Initial JS gzip | Initial CSS gzip | Initial JS+CSS gzip | Initial JS+CSS Brotli | All reachable JS+CSS gzip |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  for (const impl of report.implementations) {
    const { initial, total } = impl.bundle
    lines.push(
      `| ${impl.label} ${impl.version} | ${kib(initial.js.raw)} | ${kib(initial.css.raw)} | ${kib(initial.js.gzip)} | ${kib(initial.css.gzip)} | ${kib(initial.js.gzip + initial.css.gzip)} | ${kib(initial.js.brotli + initial.css.brotli)} | ${kib(total.js.gzip + total.css.gzip)} |`,
    )
  }
  lines.push(
    '',
    'Production assets are deduplicated through the Vite manifest. The initial footprint includes runtime dependencies, theme and the same benchmark harness. The total includes reachable lazy chunks. Compression is calculated per file.',
    '',
    '## Operation performance (ms)',
    '',
    '| Scenario | Operation | C2N wall | AG wall | C2N browser CPU | AG browser CPU | C2N renderer task | AG renderer task |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const scenario of report.scenarios) {
    const c2 = scenario.implementations.c2.summary
    const ag = scenario.implementations.ag.summary
    lines.push(`| ${scenario.id} | Cold page startup | ${fmt(median(c2.startupMs))} | ${fmt(median(ag.startupMs))} | — | — | — | — |`)
    for (const step of Object.keys(c2.steps)) {
      const a = c2.steps[step],
        b = ag.steps[step]
      lines.push(
        `| ${scenario.id} | ${stageNames[step]} | ${fmt(median(a.wallMs))} | ${fmt(median(b.wallMs))} | ${fmt(median(a.processCpuMs))} | ${fmt(median(b.processCpuMs))} | ${fmt(median(a.taskMs))} | ${fmt(median(b.taskMs))} |`,
      )
    }
  }
  lines.push(
    '',
    '## Rendering pipeline (ms)',
    '',
    '| Scenario | Operation | C2N script | AG script | C2N style | AG style | C2N layout | AG layout |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const scenario of report.scenarios) {
    const c2 = scenario.implementations.c2.summary.steps
    const ag = scenario.implementations.ag.summary.steps
    for (const step of ['mount', 'scroll', 'horizontalScroll', 'renderScroll', 'renderHorizontal']) {
      if (!c2[step]) continue
      const a = c2[step],
        b = ag[step]
      lines.push(
        `| ${scenario.id} | ${stageNames[step]} | ${fmt(median(a.scriptMs))} | ${fmt(median(b.scriptMs))} | ${fmt(median(a.styleMs))} | ${fmt(median(b.styleMs))} | ${fmt(median(a.layoutMs))} | ${fmt(median(b.layoutMs))} |`,
      )
    }
  }
  lines.push(
    '',
    'Renderer main-thread durations are Chromium CDP counters. Style and layout are browser work; script includes grid JavaScript and the shared workload driver.',
    '',
    '## Continuous scrolling frame pacing',
    '',
    '| Scenario | Axis | C2N callbacks/s | AG callbacks/s | C2N p95 gap ms | AG p95 gap ms | C2N max gap ms | AG max gap ms | C2N late frames % | AG late frames % |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const scenario of report.scenarios) {
    const c2 = scenario.implementations.c2.summary.steps
    const ag = scenario.implementations.ag.summary.steps
    for (const step of ['renderScroll', 'renderHorizontal']) {
      if (!c2[step]) continue
      const a = c2[step].frames,
        b = ag[step].frames
      lines.push(
        `| ${scenario.id} | ${step === 'renderScroll' ? 'Vertical' : 'Horizontal'} | ${fmt(median(a.callbacksPerSecond))} | ${fmt(median(b.callbacksPerSecond))} | ${fmt(median(a.p95IntervalMs))} | ${fmt(median(b.p95IntervalMs))} | ${fmt(median(a.maxIntervalMs))} | ${fmt(median(b.maxIntervalMs))} | ${fmt(median(a.lateFramePercent))} | ${fmt(median(b.lateFramePercent))} |`,
      )
    }
  }
  lines.push(
    '',
    'Each untraced scroll moves 3,600 CSS pixels over 1.8 seconds. Callback intervals are measured using requestAnimationFrame, with a late gap defined as more than 1.5 times the page’s measured idle cadence. These are frame-pacing observations, not compositor presentation FPS.',
    '',
    '## Separate paint and raster traces',
    '',
    '| Scenario | Operation | C2N paint ms | AG paint ms | C2N paint events | AG paint events | C2N raster ms | AG raster ms | C2N raster events | AG raster events |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const scenario of report.scenarios) {
    const c2 = scenario.implementations.c2.summary.steps
    const ag = scenario.implementations.ag.summary.steps
    for (const step of ['paintScroll', 'paintHorizontal']) {
      if (!c2[step]) continue
      const a = c2[step].trace,
        b = ag[step].trace
      lines.push(
        `| ${scenario.id} | ${stageNames[step]} | ${fmt(median(a.paint.durationMs))} | ${fmt(median(b.paint.durationMs))} | ${fmt(median(a.paint.events), 0)} | ${fmt(median(b.paint.events), 0)} | ${fmt(median(a.raster.durationMs))} | ${fmt(median(b.raster.durationMs))} | ${fmt(median(a.raster.events), 0)} | ${fmt(median(b.raster.events), 0)} |`,
      )
    }
  }
  lines.push(
    '',
    'Paint and raster values are sums of complete Chromium trace events in a separate repetition of the jump workloads. Raster tasks may overlap across threads. Tracing adds recording overhead; continuous scrolling is measured without tracing. A dash means no complete event for that stage was recorded.',
  )
  lines.push(
    '',
    '## DOM changes during traced scroll jumps',
    '',
    '| Scenario | Operation | C2N elements added | AG elements added | C2N elements removed | AG elements removed |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
  )
  for (const scenario of report.scenarios) {
    const c2 = scenario.implementations.c2.summary.steps
    const ag = scenario.implementations.ag.summary.steps
    for (const step of ['paintScroll', 'paintHorizontal']) {
      if (!c2[step]) continue
      const a = c2[step].mutations,
        b = ag[step].mutations
      lines.push(
        `| ${scenario.id} | ${stageNames[step]} | ${fmt(median(a.elementsAdded), 0)} | ${fmt(median(b.elementsAdded), 0)} | ${fmt(median(a.elementsRemoved), 0)} | ${fmt(median(b.elementsRemoved), 0)} |`,
      )
    }
  }
  lines.push(
    '',
    'Child-list mutation counts cover direct element additions and removals throughout each rendered grid tree. Moving an existing element contributes to both counts. Descendants of added subtrees and nested shadow-root mutations are excluded.',
  )
  lines.push(
    '',
    '## Memory and DOM',
    '',
    '| Scenario | Implementation | Mounted heap MiB | Mounted heap Δ MiB | Mounted RSS MiB | Mounted RSS Δ MiB | After transactions heap Δ MiB | After destroy heap Δ MiB | Logical rows | Physical row nodes | Cells | DOM elements | Actual row height range px |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const scenario of report.scenarios) {
    for (const impl of report.implementations) {
      const { memory, steps } = scenario.implementations[impl.id].summary
      const { stats } = steps.mount
      lines.push(
        `| ${scenario.id} | ${impl.label} | ${mib(median(memory.mount.heapBytes))} | ${mib(median(memory.mount.heapDeltaBytes))} | ${mib(median(memory.mount.rssBytes))} | ${mib(median(memory.mount.rssDeltaBytes))} | ${mib(median(memory.transactionBatch.heapDeltaBytes))} | ${mib(median(memory.destroy.heapDeltaBytes))} | ${fmt(median(stats.logicalRows), 0)} | ${fmt(median(stats.rowElements), 0)} | ${fmt(median(stats.cells), 0)} | ${fmt(median(stats.elements), 0)} | ${fmt(median(stats.minRowHeight))}–${fmt(median(stats.maxRowHeight))} |`,
      )
    }
  }
  lines.push(
    '',
    'Memory is measured after forced garbage collection. Deltas use the loaded-library and generated-dataset baseline; absolute snapshots are in JSON. RSS sums browser-process resident memory and may double-count shared pages. CPU uses cumulative browser process times for processes present at both boundaries; renderer task duration is reported separately. Wall time includes two animation frames and successful rendered-state assertions per operation or jump. Results are hardware-dependent diagnostics, not fixed performance gates.',
    '',
  )
  return lines.join('\n')
}
