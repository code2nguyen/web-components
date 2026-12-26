import { tool, type Tool } from 'ai'
import { z } from 'zod'

export const releaseSources = [
  { title: 'REL-21 · Checkout', snippet: 'Improved keyboard navigation in the country selector.' },
  { title: 'REL-24 · Notifications', snippet: 'Tooltip delays are coordinated across adjacent controls.' },
  { title: 'REL-27 · Navigation', snippet: 'Command search now supports ranked fuzzy matching.' },
]
export const draft =
  'Version 1.4 makes everyday work faster from the keyboard and calmer to look at.\n\n### What’s new\n\n- Improved keyboard navigation in the country selector.\n- Coordinated tooltip delays across adjacent controls.\n- Ranked fuzzy command search.\n\n### Before you update\n\nThere is nothing to change in your app.'
const publishInput = z.object({ markdown: z.string().min(1).max(4000) })

/** A local, app-owned publishing service. No network or real publication occurs. */
export function createReleaseService() {
  const approvals = new Map<string, string>()
  let receipt: { id: string; markdown: string } | undefined
  let writes = 0
  return {
    approve(callId: string, input: unknown) {
      const parsed = publishInput.parse(input)
      if (parsed.markdown !== draft) throw new Error('Review the exact release brief before publishing.')
      approvals.set(callId, parsed.markdown)
    },
    publish(callId: string, input: unknown, signal?: AbortSignal) {
      signal?.throwIfAborted()
      const parsed = publishInput.parse(input)
      if (approvals.get(callId) !== parsed.markdown) throw new Error('Publishing requires approval of this exact draft.')
      if (receipt) return receipt
      writes++
      receipt = { id: 'release-1.4', markdown: parsed.markdown }
      return receipt
    },
    get writes() {
      return writes
    },
  }
}
type ReleaseTools = {
  readReleaseContext: Tool<Record<string, never>, { version: string; sources: typeof releaseSources }>
  publishReleaseBrief: Tool<z.infer<typeof publishInput>, { id: string; markdown: string }>
}

export function releaseTools(service: ReturnType<typeof createReleaseService>): ReleaseTools {
  return {
    readReleaseContext: tool({
      description: 'Read the release tickets and their verified notes.',
      inputSchema: z.object({}),
      execute: async (_, { abortSignal }) => {
        abortSignal?.throwIfAborted()
        return { version: '1.4', sources: releaseSources }
      },
    }),
    publishReleaseBrief: tool({
      description: 'Publish an approved release brief to the local demonstration release log.',
      inputSchema: publishInput,
      needsApproval: true,
      execute: async (input, { toolCallId, abortSignal }) => service.publish(toolCallId, input, abortSignal),
    }),
  }
}
