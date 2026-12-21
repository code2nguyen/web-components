import { distribution } from '../report.mjs'

const rate = (items, condition) => (100 * items.filter(condition).length) / items.length

function summarize(items) {
  return {
    count: items.length,
    latencyMs: distribution(items.map((item) => item.latencyMs)),
    inputDelayMs: distribution(items.map((item) => item.inputDelayMs)),
    verifiedStateMs: distribution(items.map((item) => item.verifiedStateMs)),
    maxFrameGapMs: distribution(items.map((item) => item.maxFrameGapMs)),
    eventTimingMs: distribution(items.map((item) => item.eventTimingMs)),
    observedEventCount: items.filter((item) => item.eventTimingMs !== null).length,
    lateActionPercent: rate(items, (item) => item.lateFrames > 0),
    longTaskActionPercent: rate(items, (item) => item.longTasks > 0),
    over100msPercent: rate(items, (item) => item.latencyMs > 100),
    longTaskMs: distribution(items.map((item) => item.longTaskMs)),
  }
}

function summarizeBy(items, key) {
  const grouped = Map.groupBy(items, key)
  return Object.fromEntries([...grouped].map(([label, group]) => [label, summarize(group)]))
}

export function summarizeInteractions(samples) {
  const items = samples.flatMap((sample) => sample.interactions)
  return {
    idleFrameMs: distribution(samples.map((sample) => sample.idleFrameMs)),
    groups: summarizeBy(items, (sample) => sample.action.kind),
    actions: summarizeBy(items, (sample) => sample.label),
  }
}

const names = {
  verticalScroll: 'Vertical wheel',
  horizontalScroll: 'Horizontal wheel',
  sort: 'Sort header click',
  filter: 'Apply/change/clear filter',
  visibility: 'Hide/show column',
  schema: 'Remove/add column definition',
  resize: 'Resize column',
}
const fmt = (value) => (value == null ? '—' : value.toFixed(1))

export function interactionMarkdown(report) {
  const lines = [
    '# Table interaction smoothness',
    '',
    `Run at ${report.timestamp} · commit \`${report.environment.commit}\`${report.environment.dirty ? ' (working tree has changes)' : ''}`,
    '',
    `Status: ${report.status}${report.error ? ` — ${report.error}` : ''}`,
    '',
    `${report.environment.os} ${report.environment.arch}, ${report.environment.cpu}, Chromium ${report.environment.browser}. ${report.environment.viewport.width} × ${report.environment.viewport.height} viewport, ${report.environment.cpuRate}× CPU slowdown. ${report.samples} measured repetitions and ${report.warmups} discarded warmups per grid and scenario.`,
    '',
    'Each operation has 12 interactions per measured repetition. All interactions use trusted browser wheel, mouse or keyboard events. Latency runs from the event timestamp until the next animation callback after the requested visual state is verified. P95 is calculated from the pooled individual interactions.',
    '',
    '## Responsiveness by interaction type',
    '',
    '| Scenario | Operation | C2N p50 ms | AG p50 ms | C2N p95 ms | AG p95 ms | C2N worst ms | AG worst ms | C2N late % | AG late % | C2N long-task % | AG long-task % |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ]
  for (const scenario of report.scenarios) {
    const a = scenario.implementations.c2.summary.groups,
      b = scenario.implementations.ag.summary.groups
    for (const key of Object.keys(a)) {
      lines.push(
        `| ${scenario.id} | ${names[key]} | ${fmt(a[key].latencyMs.median)} | ${fmt(b[key].latencyMs.median)} | ${fmt(a[key].latencyMs.p95)} | ${fmt(b[key].latencyMs.p95)} | ${fmt(a[key].latencyMs.max)} | ${fmt(b[key].latencyMs.max)} | ${fmt(a[key].lateActionPercent)} | ${fmt(b[key].lateActionPercent)} | ${fmt(a[key].longTaskActionPercent)} | ${fmt(b[key].longTaskActionPercent)} |`,
      )
    }
  }
  lines.push(
    '',
    'Late % is the share of interactions containing a callback gap greater than 1.5× idle cadence. Long-task % is the share overlapping a main-thread long task (at least 50 ms).',
    '',
    '## Frame pacing and recorded Event Timing',
    '',
    '| Scenario | Operation | C2N p95 max frame gap ms | AG p95 max frame gap ms | C2N observed Event Timing p95 ms | AG observed Event Timing p95 ms | C2N observed count | AG observed count |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  )
  for (const scenario of report.scenarios) {
    const a = scenario.implementations.c2.summary.groups,
      b = scenario.implementations.ag.summary.groups
    for (const key of Object.keys(a)) {
      lines.push(
        `| ${scenario.id} | ${names[key]} | ${fmt(a[key].maxFrameGapMs.p95)} | ${fmt(b[key].maxFrameGapMs.p95)} | ${fmt(a[key].eventTimingMs?.p95)} | ${fmt(b[key].eventTimingMs?.p95)} | ${a[key].observedEventCount}/${a[key].count} | ${b[key].observedEventCount}/${b[key].count} |`,
      )
    }
  }
  lines.push(
    '',
    'Event Timing observations are thresholded by Chromium at 16 ms. Missing entries, including wheel events, remain absent, so the recorded-only p95 describes observed events. The verified-frame latency is the primary comparison across every interaction.',
    '',
    '## Individual action latency (ms)',
    '',
    '| Scenario | Action | C2N p50 | AG p50 | C2N p95 | AG p95 |',
    '| --- | --- | ---: | ---: | ---: | ---: |',
  )
  for (const scenario of report.scenarios) {
    const a = scenario.implementations.c2.summary.actions,
      b = scenario.implementations.ag.summary.actions
    for (const key of Object.keys(a))
      lines.push(
        `| ${scenario.id} | ${key} | ${fmt(a[key].latencyMs.median)} | ${fmt(b[key].latencyMs.median)} | ${fmt(a[key].latencyMs.p95)} | ${fmt(b[key].latencyMs.p95)} |`,
      )
  }
  lines.push(
    '',
    'Scroll uses the physical viewport wheel events, sorting clicks each grid’s own score header, and the same trusted keyboard commands drive public filtering and column APIs. A visible-state assertion checks each update, including sorted cell text, filtered row count and first row, column presence and width. The filter and column commands measure the grid response following an application action. Popup opening, input debounce and external toolbar rendering are separate UI workloads. This is a controlled laboratory interaction comparison; field INP depends on real application usage and devices.',
    '',
  )
  return lines.join('\n')
}
