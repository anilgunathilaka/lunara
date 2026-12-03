import 'server-only';
import { cachedRead } from '@/lib/catalogue/cache';
import { z } from 'zod';
import { getTranslations } from 'next-intl/server';
import { getPrisma } from '@/lib/prisma';
import { mediaUrl } from '@/lib/media/photos';
import { HERO_BANNERS } from '@/lib/home/hero';

/**
 * Home hero banners set in /ops/banners (founder decision 2026-11-29): a
 * desktop image and, optionally, a phone image for each, in the admin's
 * order. Kept as one site_setting row (no table of its own). Until the
 * admin first changes them, the founder's original banners (lib/home/hero.ts)
 * are the list.
 */
export const HERO_BANNERS_KEY = 'home.heroBanners';
export const MAX_HERO_BANNERS = 6;
/** Banners are shown exactly as uploaded: keep them compressed (WebP). */
export const MAX_BANNER_BYTES = 6 * 1024 * 1024;

export const bannerFocus = z.enum(['start', 'center', 'end']);
export type BannerFocus = z.infer<typeof bannerFocus>;

/** An internal page, e.g. /shop or /shop/roselle-grace. */
export const bannerHref = z
  .string()
  .trim()
  .max(200)
  .regex(/^\/(?!\/)[A-Za-z0-9\-._~/?=&%#]*$/);

const storedBanner = z.object({
  id: z.string().min(1).max(60),
  /** Storage key (uploaded) or full URL (the founder's originals). */
  desktop: z.string().min(1).max(500),
  mobile: z.string().min(1).max(500).nullable(),
  alt: z.object({ en: z.string().min(1).max(300), si: z.string().max(300).optional(), ta: z.string().max(300).optional() }),
  href: bannerHref,
  focus: bannerFocus,
});
export type StoredBanner = z.infer<typeof storedBanner>;
const storedList = z.array(storedBanner).max(MAX_HERO_BANNERS);

/** The founder's original banners, with their alt text in all three languages. */
export async function originalBanners(): Promise<StoredBanner[]> {
  const [en, si, ta] = await Promise.all(
    (['en', 'si', 'ta'] as const).map((locale) => getTranslations({ locale, namespace: 'home.hero.banners' })),
  );
  return HERO_BANNERS.map((banner, i) => ({
    id: `original-${i + 1}`,
    desktop: banner.src,
    mobile: null,
    alt: { en: en!(banner.altKey), si: si!(banner.altKey), ta: ta!(banner.altKey) },
    href: '/shop',
    focus: banner.focus,
  }));
}

/** The stored list, or null when the admin has never changed it. */
export function parseBanners(value: unknown): StoredBanner[] | null {
  const parsed = storedList.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The banners in the admin's order (the originals until first changed). */
export async function readBanners(): Promise<StoredBanner[]> {
  const row = await getPrisma().siteSetting.findUnique({ where: { key: HERO_BANNERS_KEY } });
  return (row && parseBanners(row.value)) ?? (await originalBanners());
}

const cachedBanners = cachedRead('heroBanners', readBanners);

export interface HeroBannerView {
  src: string;
  /** Phone image; without one, phones crop the desktop image around `focus`. */
  mobileSrc: string | null;
  alt: string;
  href: string;
  focus: BannerFocus;
}

/** For the home page: URLs and alt text in the page's language. Never throws. */
export async function heroBannersFor(locale: string): Promise<HeroBannerView[]> {
  // The home page reads them through the catalogue cache (docs/4-architecture.md §3.3); the admin reads them live.
  const list = await cachedBanners().catch(() => originalBanners());
  const lang = locale === 'si' || locale === 'ta' ? locale : 'en';
  return list.map((b) => ({
    src: mediaUrl(b.desktop),
    mobileSrc: b.mobile ? mediaUrl(b.mobile) : null,
    alt: b.alt[lang] || b.alt.en,
    href: b.href,
    focus: b.focus,
  }));
}

/** Whether a stored image is one of ours to delete (an uploaded key, not an original URL). */
export function isUploadedKey(value: string | null): value is string {
  return !!value && !/^(https?:)?\//.test(value);
}
