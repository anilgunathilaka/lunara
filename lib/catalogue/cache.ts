import 'server-only';
import { revalidateTag, unstable_cache } from 'next/cache';

/**
 * The catalogue cache (docs/4-architecture.md §3.3, founder decision
 * 2026-12-03). Catalogue reads are cached under one tag, so customer pages
 * skip the database round trip to Tokyo. Every write that can change what a
 * customer sees calls refreshCatalogue() once it has committed. The expiry
 * below is only a safety net for a write that forgot to.
 *
 * Never use this for checkout, cart quotes or stock decrements: they must
 * read Postgres.
 */

export const CATALOGUE_TAG = 'catalogue';

/** Safety net: at most this many seconds stale if a write forgot to refresh. */
const SAFETY_SECONDS = 300;

/**
 * A cached version of a catalogue read. `key` names the read; its arguments
 * are added to the key by unstable_cache. The function must return plain
 * JSON-safe data (no Dates, Decimals or class instances), and it must not
 * call connection() or other request APIs. Callers do that outside.
 */
export function cachedRead<A extends unknown[], R>(key: string, read: (...args: A) => Promise<R>): (...args: A) => Promise<R> {
  return unstable_cache(read, ['catalogue', key], { tags: [CATALOGUE_TAG], revalidate: SAFETY_SECONDS });
}

/**
 * The catalogue changed: the next page load reads fresh data. Call it after
 * the write has committed, never inside a transaction, or a visitor in
 * between could cache the old data again.
 */
export function refreshCatalogue(): void {
  try {
    revalidateTag(CATALOGUE_TAG, { expire: 0 });
  } catch (error) {
    // Outside a request (a script, say) there is no cache to clear. The
    // write itself has already succeeded, so this must never undo it.
    console.error('[catalogue] cache refresh failed:', error);
  }
}
