import type { NeonClient } from '../lib/neon'

/** Force a fresh session/JWT fetch, bypassing the neon-js in-memory cache. */
export async function forceFetchSession(client: NeonClient): Promise<void> {
  await client.auth.getSession({
    fetchOptions: {
      headers: { 'X-Force-Fetch': 'true' },
    },
  })
}
