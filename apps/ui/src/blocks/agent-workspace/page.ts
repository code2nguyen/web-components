import { agentWorkspace, frameworks } from '../catalog'
import { connectBlock } from '../workspace'

void connectBlock({
  id: agentWorkspace.id,
  defaults: {},
  customize: (files) => files,
  integrationRequest: (
    framework,
    _settings,
    url,
  ) => `Help me integrate an agent workspace into my ${frameworks[framework]} application. Use the c2n-components skill if available.

First, ask me together about the host route, message and tool types, SDK or service, streaming and cancellation, which actions require approval, and what a new message does to a question that still waits. Skip answers I already provided, offer editable defaults, and wait before changing files.

Use the source for my framework at ${url}. Adapt the controlled state and action callback to the application's service. The included preview fixture is local only. Keep tool execution, validation and approval in the application, use the existing theme, and verify streaming, rejection, a failed action, retry, cancellation and keyboard access. If the reference is unavailable, ask for the files from Source.`,
})
