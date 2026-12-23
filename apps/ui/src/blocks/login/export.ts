import { frameworks, type BlockFile, type Framework } from '../catalog'
import type { Ways } from './model'

const literal = /(const defaultWays(?:: Ways)? = )\{ code: (?:true|false), passkey: (?:true|false) \}/g

export function customize(files: BlockFile[], { code, passkey }: Ways) {
  let matches = 0
  const result = files.map((file) => {
    const source = file.source.replace(literal, (_, prefix) => {
      matches++
      return `${prefix}{ code: ${code}, passkey: ${passkey} }`
    })
    return { ...file, source }
  })
  if (matches !== 1) throw new Error('Missing or ambiguous ways to log in')
  return result
}

export function integrationRequest(framework: Framework, { code, passkey }: Ways, url: string) {
  const ways = ['a password', ...(code ? ['a 6-digit code sent by email'] : []), ...(passkey ? ['a passkey'] : [])]
  return `Help me add a login page to my ${frameworks[framework]} project. Use the c2n-components skill if available.

In your first reply, ask the missing questions together, skipping anything I already answered. Offer these examples for me to accept or edit. Wait for my answers before writing code or changing files.

1. Which auth service do I use, such as Better Auth, Supabase or my own API? If I have none, stop there and help me choose one first.
2. Which ways to log in should it offer? Start with ${new Intl.ListFormat('en').format(ways)}.
3. Which logo and text should replace the Wayline example, and where should the Create an account link go?
4. Where should people land after logging in, and which page does the password reset link open?

After I answer, adapt the files at this link to my project’s conventions, theme and auth service.
${url}
Each callback must reject when the service refuses, because some auth clients return an error instead of throwing one. Keep the same message whether or not an address has an account. Leave sessions, tokens and permissions to my auth service and check them on the server. Never ask for real passwords. Verify a wrong password, a wrong code, a lost connection, keyboard access and the build. If the reference is unavailable, ask me for the files from Source.`
}
