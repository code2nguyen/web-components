import { accountSecurity, frameworks } from '../catalog'
import { connectBlock } from '../workspace'

void connectBlock({
  id: accountSecurity.id,
  defaults: {},
  customize: (files) => files,
  integrationRequest: (
    framework,
    _settings,
    url,
  ) => `Help me add an account security section to my ${frameworks[framework]} project. Use the c2n-components skill if available.

In your first reply, ask the missing questions together, skipping anything I already answered. Offer these examples for me to accept or edit. Wait for my answers before writing code or changing files.

1. Which page should it go on?
2. Which auth service do I use, and does it support passkeys and listing sessions? Leave out the section it does not support.
3. What should each device show? Start with the browser and system, the city and when it was last active.
4. Should deleting the last passkey be refused when the account has no password?

After I answer, adapt the files at this link to my project’s conventions, theme and auth service.
${url}
Load the lists before mounting the block and pass them as initial, or pass null while they load. Each callback must reject when the service refuses. Check on the server that a passkey or session belongs to the person asking, and never send session tokens to the page. Verify a refusal, a lost connection, keyboard access and the build. If the reference is unavailable, ask me for the files from Source.`,
})
