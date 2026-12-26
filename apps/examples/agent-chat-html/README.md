# Release assistant · Vercel AI SDK

A complete HTML/TypeScript reference app for generating a release brief, monitoring tool calls, reviewing a cited Markdown artifact and explicitly approving a local simulated publication.

## Run

```sh
pnpm --dir apps/examples/agent-chat-html run dev
pnpm --dir apps/examples/agent-chat-html run test:unit
pnpm --dir apps/examples/agent-chat-html run build
pnpm --dir apps/examples/agent-chat-html run test:browser
```

The example uses AI SDK 7's `ToolLoopAgent`, `DirectChatTransport`, `AbstractChat` and `addToolApprovalResponse` with a deterministic `MockLanguageModelV4`. The SDK controls the streaming protocol, tool execution and approval continuation. The fixture provider has fixed local release records, so the demo works on GitHub Pages without an API endpoint or credentials. Nothing is sent to a model provider or published externally.

The local publishing service validates the exact draft, binds approvals to tool call IDs and makes duplicate publication idempotent. Declining an approval never writes to the log, and a new message declines the question that still waits. Stop, Retry and New conversation exercise abort, recovery and isolation.

## UI integration

- `workspace.ts`, `workspace.css`, and `model.ts` are the local UI composition. It receives ordinary view state and a callback and can be adapted to any application or SDK. The conversation uses `c2-chat-message-list`, `c2-chat-message`, streaming `c2-markdown` and `c2-chat-input`. Each tool is one line with its state, `c2-spinner` while it runs and `c2-details` to unfold what it read. The question before publishing stands under the answer it belongs to, with two buttons, and the draft opens beside the conversation (over it on a phone) with `c2-markdown`, `c2-citation-list` and `c2-copy-button`.
- `session.ts` adapts actual SDK UI message parts and statuses to the view. The SDK owns the agent loop, and the app owns the domain authorization and tool implementations in `release.ts`.
- `fixture-model.ts` supplies deterministic, streamed model responses, including an optional provider failure. For a real deployed service, configure a provider and tools on the server and use the SDK transport appropriate to that deployment; the app's local UI composition can remain the same.

The host updates `WorkspaceState` and handles the `WorkspaceAction` callback. These are the component APIs used to connect the view.

| Interaction  | Public component APIs                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| Conversation | `c2-chat-input` `submit-message` and `toolbar` slot, `c2-chat-message` `align`, `c2-chat-message-list` `empty` slot |
| Streaming    | `c2-markdown` `value`, `streaming` and `image-policy`                                                               |
| Execution    | `c2-details` `title` slot, `c2-spinner`                                                                             |
| Decision     | `c2-button` `running`, `disabled` and `click`                                                                       |
| Artifact     | `c2-markdown` `value`, `c2-citation-list` `sources`, `c2-copy-button` `value`                                       |

See the [AI SDK transport](https://ai-sdk.dev/docs/ai-sdk-ui/transport), [tool approvals](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage) and [testing](https://ai-sdk.dev/docs/ai-sdk-core/testing) documentation for the SDK APIs used here.
