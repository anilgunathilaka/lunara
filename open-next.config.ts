import { defineCloudflareConfig } from '@opennextjs/cloudflare';
import r2IncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache';
import { withRegionalCache } from '@opennextjs/cloudflare/overrides/incremental-cache/regional-cache';
import doShardedTagCache from '@opennextjs/cloudflare/overrides/tag-cache/do-sharded-tag-cache';

/**
 * Next's cache on Workers (docs/4-architecture.md §2.3, §3.3, founder
 * decision 2026-12-03).
 *
 * - Incremental cache: R2 bucket `lunara-next-cache` (binding
 *   NEXT_INC_CACHE_R2_BUCKET). It holds the prerendered content pages, which
 *   deploy uploads, and the catalogue data cache (lib/catalogue/cache.ts).
 *   The regional Cache API copy in front of it only saves R2 round trips:
 *   every read still checks the tag cache, so a cleared tag takes effect.
 * - Tag cache: the DOShardedTagCache Durable Object (binding
 *   NEXT_TAG_CACHE_DO_SHARDED), so revalidateTag('catalogue') reaches every
 *   location. Its own regional cache adds at most 5 s before a refresh is
 *   seen everywhere.
 * - No queue: nothing uses time-based ISR. Catalogue pages render per
 *   request (connection()); only their data is cached.
 */
export default defineCloudflareConfig({
  incrementalCache: withRegionalCache(r2IncrementalCache, { mode: 'short-lived' }),
  tagCache: doShardedTagCache({ baseShardSize: 2, regionalCache: true, regionalCacheTtlSec: 5 }),
  enableCacheInterception: true,
});
