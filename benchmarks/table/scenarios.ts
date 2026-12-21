export interface Scenario {
  id: string
  label: string
  rows: number
  mode: 'uniform' | 'wide' | 'wrapped'
}

export const scenarios: Scenario[] = [
  { id: 'flat-1k', label: '1,000 rows · 8 columns', rows: 1_000, mode: 'uniform' },
  { id: 'flat-10k', label: '10,000 rows · 8 columns', rows: 10_000, mode: 'uniform' },
  { id: 'flat-100k', label: '100,000 rows · 8 columns', rows: 100_000, mode: 'uniform' },
  { id: 'flat-250k', label: '250,000 rows · 8 columns', rows: 250_000, mode: 'uniform' },
  { id: 'wide-10k', label: '10,000 rows · 80 columns, pinned edges', rows: 10_000, mode: 'wide' },
  { id: 'wrapped-10k', label: '10,000 rows · variable text heights', rows: 10_000, mode: 'wrapped' },
]

export type Row = { id: string; score: number; amount: number; [field: string]: string | number }
export interface Column {
  field: string
  title: string
  width: number
  pinned?: 'start' | 'end'
}

const baseColumns: Column[] = [
  { field: 'id', title: 'ID', width: 90 },
  { field: 'name', title: 'Customer', width: 150 },
  { field: 'region', title: 'Region', width: 100 },
  { field: 'status', title: 'Status', width: 100 },
  { field: 'score', title: 'Score', width: 110 },
  { field: 'amount', title: 'Amount', width: 110 },
  { field: 'quantity', title: 'Quantity', width: 100 },
  { field: 'description', title: 'Description', width: 260 },
]

export function columnsFor(scenario: Scenario): Column[] {
  if (scenario.mode !== 'wide') return baseColumns
  return [
    { ...baseColumns[0], pinned: 'start' },
    ...baseColumns.slice(1, -1),
    ...Array.from({ length: 72 }, (_, i) => ({ field: `metric${i}`, title: `Metric ${i + 1}`, width: 100 })),
    { ...baseColumns[7], pinned: 'end', width: 140 },
  ]
}

export function dataFor(scenario: Scenario): Row[] {
  return Array.from({ length: scenario.rows }, (_, index) => {
    const row: Row = {
      id: String(index),
      name: `Customer ${index % 10_000}`,
      region: ['North', 'South', 'East', 'West'][index % 4],
      status: ['Open', 'Paid', 'Review'][index % 3],
      score: (index * 7919) % scenario.rows,
      amount: (index * 37) % 500_000,
      quantity: (index % 19) + 1,
      description: scenario.mode === 'wrapped' ? 'A delivery description with additional order details. '.repeat((index % 5) + 1) : `Order ${index}`,
    }
    if (scenario.mode === 'wide') {
      for (let metric = 0; metric < 72; metric++) row[`metric${metric}`] = (index * 13 + metric * 7) % 10_000
    }
    return row
  })
}

export const verticalFractions = [0.1, 0.6, 0.3, 0.9, 0]
export const horizontalTargets = ['metric20', 'metric55', 'metric35', 'name']
export const rowHeight = 36
export const rowBuffer = 6

export const steps = [
  'mount',
  'scroll',
  'renderScroll',
  'paintScroll',
  'horizontalScroll',
  'renderHorizontal',
  'paintHorizontal',
  'sort',
  'filter',
  'transactions',
  'transactionBatch',
  'destroy',
] as const
export type Step = (typeof steps)[number]

export function stepsFor(scenario: Scenario): Step[] {
  return steps.filter((step) => !['horizontalScroll', 'renderHorizontal', 'paintHorizontal'].includes(step) || scenario.mode === 'wide')
}
