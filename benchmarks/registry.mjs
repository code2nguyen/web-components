import { scenarios, stepsFor } from './table/scenarios.ts'
import { markdown } from './table/report.mjs'
import { collectInteractionSample } from './table/interaction-runner.mjs'
import { interactionMarkdown, summarizeInteractions } from './table/interaction-report.mjs'

// Every new suite supplies its own isolated HTML entries, deterministic scenarios and step list.
export const components = {
  table: {
    implementations: [
      { id: 'c2', label: 'C2N Table', entry: 'table/c2.html', package: '@c2n/components' },
      { id: 'ag', label: 'AG Grid Community', entry: 'table/ag.html', package: 'ag-grid-community' },
    ],
    scenarios,
    steps: stepsFor,
    memoryStages: ['mount', 'transactions', 'transactionBatch', 'destroy'],
    traceSteps: ['paintScroll', 'paintHorizontal'],
    report: markdown,
    suites: {
      interactions: {
        implementations: [
          { id: 'c2', label: 'C2N Table', entry: 'table/interaction-c2.html', package: '@c2n/components' },
          { id: 'ag', label: 'AG Grid Community', entry: 'table/interaction-ag.html', package: 'ag-grid-community' },
        ],
        scenarios,
        defaultScenarios: ['flat-250k', 'wide-10k', 'wrapped-10k'],
        collect: collectInteractionSample,
        summarize: summarizeInteractions,
        report: interactionMarkdown,
      },
    },
  },
}
