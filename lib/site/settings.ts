import 'server-only';
import { cachedRead } from '@/lib/catalogue/cache';
import { getPrisma } from '@/lib/prisma';

/**
 * Site-wide switches the admin changes in /ops (founder decision 2026-11-23),
 * one row per key in site_setting. A missing row means the default.
 */
export const SETTING_KEYS = {
  /** Whether the home page shows the Top sell section. Default: shown. */
  homeTopSellVisible: 'home.topSell.visible',
} as const;

export async function getHomeTopSellVisible(): Promise<boolean> {
  const row = await getPrisma().siteSetting.findUnique({ where: { key: SETTING_KEYS.homeTopSellVisible } });
  return row ? row.value !== false : true;
}

/** The same, through the catalogue cache, for the home page only (docs/4-architecture.md §3.3). */
export const getHomeTopSellVisibleCached = cachedRead('homeTopSellVisible', getHomeTopSellVisible);

/** Where returns go, printed on delivery slips (founder decision 2026-11-30). Edited on the slip page. */
export const RETURN_ADDRESS_KEY = 'slip.returnAddress';

export interface ReturnAddress {
  address: string;
  phone: string;
}

export async function getReturnAddress(): Promise<ReturnAddress> {
  const row = await getPrisma().siteSetting.findUnique({ where: { key: RETURN_ADDRESS_KEY } });
  const value = (row?.value ?? {}) as Partial<ReturnAddress>;
  return { address: typeof value.address === 'string' ? value.address : '', phone: typeof value.phone === 'string' ? value.phone : '' };
}
