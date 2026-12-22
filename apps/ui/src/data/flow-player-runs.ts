import type { FlowRecordedMessage } from '@c2n/components/flow'

/** The second run of each card of the flow player gallery that has one, by the id of its flow. */
export const OTHER_RUNS: Record<string, { back: string; run: FlowRecordedMessage[] }> = {
  'fpg-runs': {
    back: 'Rejected order',
    run: [
      { source: 'raw', target: 'validate', label: 'order.created', note: 'The validator reads the next order.' },
      { source: 'validate', target: 'warehouse', label: 'order.valid', note: 'The schema matches, so the order is stored.' },
    ],
  },
  'fpg-pipeline': {
    back: 'Valid order',
    run: [
      { source: 'web', target: 'raw', label: 'order.created', note: 'This order has no total.' },
      { source: 'raw', target: 'validate', label: 'order.created', note: 'The validator reads the next message from the topic.' },
      {
        source: 'validate',
        target: 'rejected',
        kind: 'error',
        label: 'order.invalid',
        note: 'The total is missing. The order is set aside, and the pipeline keeps going.',
      },
    ],
  },
  'fpg-architecture': {
    back: 'Checkout',
    run: [
      { source: 'app', target: 'gateway', kind: 'request', label: 'GET /orders', note: 'The app opens after a long break.' },
      { source: 'gateway', target: 'auth', kind: 'request', label: 'verify', note: 'The gateway checks the session.' },
      { source: 'auth', target: 'cache', kind: 'request', label: 'GET session', note: 'Auth looks it up in the cache.' },
      { source: 'cache', target: 'auth', kind: 'response', label: 'not found', note: 'The session has expired.' },
      { source: 'auth', target: 'gateway', kind: 'error', label: 'expired', note: 'Auth refuses the request.' },
      { source: 'gateway', target: 'app', kind: 'error', label: '401', note: 'No service behind the gateway was touched.' },
    ],
  },
  'fpg-approval': {
    back: 'Large purchase',
    run: [
      { source: 'request', target: 'check', label: 'PR-209', note: 'An employee asks for a keyboard.' },
      { source: 'check', target: 'limit', label: 'PR-209', note: 'The policy check passes.' },
      { source: 'limit', target: 'auto', label: 'PR-209', note: 'Under the limit, so no one has to look.' },
      { source: 'auto', target: 'pay', label: 'approved', note: 'Paid without waiting.' },
    ],
  },
}
