/** The idle time after which the server ends a session. Short values are for tests. */
export const IDLE_SECONDS = Number(process.env.SESSION_IDLE_SECONDS) || 30 * 60
/** A session is prolonged at most this often: activity in between costs no write. */
export const REFRESH_SECONDS = Math.min(60, Math.floor(IDLE_SECONDS / 10))
