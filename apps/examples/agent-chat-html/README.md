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

The local publishing service validates the exact draft, binds approvals to tool call IDs and makes duplicate publication idempotent. Declining an approval never writes to the log. Stop, Retry and New conversation exercise abort, recovery and isolation.

## UI integration

- `workspace.ts`, `workspace.css`, and `model.ts` are the local UI composition. It receives ordinary view state and a callback and can be adapted to any application or SDK. The conversation uses `c2-chat-message-list`, `c2-chat-message`, streaming `c2-markdown` and `c2-chat-input`. Tools use `c2-details`, `c2-steps`, `c2-badge`, `c2-spinner` and `c2-code-viewer`. Approval uses existing cards and buttons, and the draft uses Markdown and `c2-citation-list`.
- `session.ts` adapts actual SDK UI message parts and statuses to the view. The SDK owns the agent loop, and the app owns the domain authorization and tool implementations in `release.ts`.
- `fixture-model.ts` supplies deterministic, streamed model responses, including an optional provider failure. For a real deployed service, configure a provider and tools on the server and use the SDK transport appropriate to that deployment; the app's local UI composition can remain the same.

The host updates `WorkspaceState` and handles the `WorkspaceAction` callback. These are the component APIs used to connect the view.

| Interaction  | Public component APIs                                                                                             |
| ------------ | ----------------------------------------------------------------------------------------------------------------- |
| Conversation | `c2-chat-input` `submit-message`, `c2-chat-message` `align` and `title` slot, `c2-chat-message-list` `empty` slot |
| Streaming    | `c2-markdown` `value`, `streaming` and `image-policy`                                                             |
| Execution    | `c2-details` `label` and `header-content` slot, `c2-step` `status`, `c2-badge` `tone`, `c2-spinner` `label`       |
| Decision     | `c2-card` content, `c2-button` `disabled` and `click`                                                             |
| Artifact     | `c2-markdown` `value`, `c2-citation-list` `sources`, `c2-code-viewer` `code`, `language` and `copyable`           |

See the [AI SDK transport](https://ai-sdk.dev/docs/ai-sdk-ui/transport), [tool approvals](https://ai-sdk.dev/docs/ai-sdk-ui/chatbot-tool-usage) and [testing](https://ai-sdk.dev/docs/ai-sdk-core/testing) documentation for the SDK APIs used here.
