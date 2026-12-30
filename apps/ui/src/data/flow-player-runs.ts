import type { FlowRecordedMessage } from '@c2n/components/flow'

/** The other run of the approval workflow in the flow player gallery: a purchase under the limit. */
export const SMALL_PURCHASE: FlowRecordedMessage[] = [
  { source: 'request', target: 'check', label: 'PR-209', note: 'An employee asks for a keyboard.' },
  { source: 'check', target: 'limit', label: 'PR-209', note: 'The policy check passes.' },
  { source: 'limit', target: 'auto', label: 'PR-209', note: 'Under the limit, so no one has to look.' },
  { source: 'auto', target: 'pay', label: 'approved', note: 'Paid without waiting.' },
]
