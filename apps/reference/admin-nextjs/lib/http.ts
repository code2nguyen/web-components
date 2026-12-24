/** An answer that is not a success. The `message` is shown to the user, so it says nothing of the inside. */
export class HttpError extends Error {
  readonly status: number
  /** Added to the body, such as `errors` by field, or the `current` record of a conflict. */
  readonly details: Record<string, unknown>

  constructor(status: number, message: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.details = details
  }
}

/** Wraps a route handler: an `HttpError` becomes its answer, anything else a 500 that says nothing. */
export function route<Args extends [Request, ...unknown[]]>(handler: (...args: Args) => Promise<unknown>) {
  return async (...args: Args): Promise<Response> => {
    try {
      assertSameOrigin(args[0])
      return Response.json(await handler(...args), { headers: { 'cache-control': 'no-store' } })
    } catch (error) {
      if (error instanceof HttpError) return Response.json({ message: error.message, ...error.details }, { status: error.status })
      console.error(error)
      return Response.json({ message: 'Something went wrong.' }, { status: 500 })
    }
  }
}

/** The session cookie is `SameSite=Lax`, which still lets a sibling subdomain send it: a change must come from this origin. */
function assertSameOrigin(request: Request) {
  if (request.method === 'GET') return
  const allowed = process.env.BETTER_AUTH_URL && new URL(process.env.BETTER_AUTH_URL).origin
  if (!allowed || request.headers.get('origin') !== allowed) throw new HttpError(403, 'This request did not come from the app.')
}

/** The JSON of a request, read no further than `limit` bytes. */
export async function readJson(request: Request, limit = 1_000_000): Promise<unknown> {
  const tooLarge = () => new HttpError(413, 'The request is too large.')
  if (Number(request.headers.get('content-length')) > limit) throw tooLarge()
  const chunks: Uint8Array[] = []
  let size = 0
  // `content-length` is what the client says; this is what it sends.
  for await (const chunk of (request.body ?? []) as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength
    if (size > limit) throw tooLarge()
    chunks.push(chunk)
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'The request is not JSON.')
  }
}
