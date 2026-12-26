import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { draft } from './release.ts'

// A deterministic provider drives the real AI SDK agent and streaming protocol without credentials or network calls.
type ModelCall = Parameters<MockLanguageModelV4['doStream']>[0]
type Chunk = Awaited<ReturnType<MockLanguageModelV4['doStream']>>['stream'] extends ReadableStream<infer T> ? T : never
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 12, text: 12, reasoning: undefined },
}

export function createFixtureModel() {
  let sequence = 0
  let failNext = false
  const model = new MockLanguageModelV4({
    provider: 'local-demo',
    modelId: 'release-fixture',
    doStream: async ({ prompt, abortSignal }: ModelCall) => {
      abortSignal?.throwIfAborted()
      if (failNext) {
        failNext = false
        throw new Error('Simulated provider error. Retry to continue.')
      }
      const turn = prompt.slice(prompt.map((message) => message.role).lastIndexOf('user') + 1)
      const results = turn.flatMap((message) => (message.role === 'tool' ? message.content.filter((part) => part.type === 'tool-result') : []))
      const published = results.find((part) => part.toolName === 'publishReleaseBrief')
      const read = results.find((part) => part.toolName === 'readReleaseContext')
      const id = `fixture-${++sequence}`
      let text: string
      let call: Chunk | undefined
      if (published) {
        text =
          published.output.type === 'execution-denied'
            ? 'The draft is still here if you change your mind.'
            : published.output.type === 'json'
              ? 'The brief is now in the local release log.'
              : 'Publication could not be completed. Review the tool result.'
      } else if (read) {
        text = 'I read the three tickets in this release and wrote a brief. Take a look before it goes out.'
        call = { type: 'tool-call', toolCallId: `${id}-publish`, toolName: 'publishReleaseBrief', input: JSON.stringify({ markdown: draft }) }
      } else {
        text = 'I’ll read the release tickets first.'
        call = { type: 'tool-call', toolCallId: `${id}-read`, toolName: 'readReleaseContext', input: '{}' }
      }
      const chunks: Chunk[] = [
        { type: 'stream-start', warnings: [] },
        { type: 'text-start', id },
      ]
      for (const word of text.match(/\S+\s*/g) ?? []) chunks.push({ type: 'text-delta', id, delta: word })
      chunks.push({ type: 'text-end', id })
      if (call) chunks.push(call)
      chunks.push({ type: 'finish', finishReason: { unified: call ? 'tool-calls' : 'stop', raw: undefined }, usage })
      return { stream: simulateReadableStream({ chunks, initialDelayInMs: 120, chunkDelayInMs: 42 }) }
    },
  })
  return {
    model,
    failOnce: () => {
      failNext = true
    },
  }
}
