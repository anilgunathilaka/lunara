'use server';

import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { getPrisma } from '@/lib/prisma';
import { getStorage } from '@/lib/storage';
import { photoKey, sniffPhoto } from '@/lib/media/photos';
import {
  HERO_BANNERS_KEY,
  MAX_BANNER_BYTES,
  MAX_HERO_BANNERS,
  bannerFocus,
  bannerHref,
  isUploadedKey,
  originalBanners,
  parseBanners,
  type StoredBanner,
} from '@/lib/home/banners';
import { OpsError, checkbox, langOf, opsLocale, run } from './flow';
import { requireStaffAction } from './staff';
import type { Staff } from './staff';

/**
 * Home hero banners (founder decision 2026-11-29): add, edit, reorder and
 * delete, in /ops/banners. Images are stored byte-for-byte (§4) under
 * home/banners/. Every change is one audited write of the whole list.
 */

const text = (max: number) => z.string().trim().max(max);
const details = {
  locale: opsLocale,
  altEn: text(300).pipe(z.string().min(3)),
  altSi: text(300).optional(),
  altTa: text(300).optional(),
  href: z.preprocess((v) => (typeof v === 'string' && v.trim() === '' ? '/shop' : v), bannerHref),
  focus: bannerFocus,
};

interface Upload {
  key: string;
  bytes: Uint8Array;
  contentType: string;
}

/** The image in `field`, checked (JPEG, PNG or WebP, within the size limit); null when none was chosen. */
async function readImage(form: FormData, field: string, bannerId: string): Promise<Upload | null> {
  const file = form.get(field);
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > MAX_BANNER_BYTES) throw new OpsError('bannerImage');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = sniffPhoto(bytes);
  if (!format) throw new OpsError('bannerImage');
  return { key: photoKey('banner', bannerId, format.ext), bytes, contentType: format.contentType };
}

/** Stores the uploads; on any later failure `cleanUp` removes them again. */
async function store(uploads: (Upload | null)[]): Promise<{ keys: string[]; cleanUp: () => Promise<void> }> {
  const storage = getStorage();
  const done: string[] = [];
  const cleanUp = async () => {
    await Promise.all(done.map((key) => storage.delete(key).catch(() => undefined)));
  };
  try {
    for (const upload of uploads) {
      if (!upload) continue;
      await storage.put({ key: upload.key, body: upload.bytes, contentType: upload.contentType });
      done.push(upload.key);
    }
  } catch (error) {
    await cleanUp();
    throw error;
  }
  return { keys: done, cleanUp };
}

/** Removes images no banner uses any more (uploaded ones only; the originals stay). */
async function discard(keys: (string | null)[]): Promise<void> {
  const storage = getStorage();
  await Promise.all(keys.filter(isUploadedKey).map((key) => storage.delete(key).catch(() => undefined)));
}

/**
 * Locks the banner list, applies `change`, writes it and the audit row.
 * The first change starts from the founder's original banners.
 */
async function mutate(staff: Staff, action: string, change: (list: StoredBanner[]) => StoredBanner[]): Promise<{ before: StoredBanner[]; after: StoredBanner[] }> {
  const originals = await originalBanners();
  return getPrisma().$transaction(async (tx) => {
    await tx.siteSetting.upsert({
      where: { key: HERO_BANNERS_KEY },
      create: { key: HERO_BANNERS_KEY, value: originals as unknown as Prisma.InputJsonValue, updatedBy: staff.email },
      update: {},
    });
    await tx.$queryRaw`select key from site_setting where key = ${HERO_BANNERS_KEY} for update`;
    const row = await tx.siteSetting.findUnique({ where: { key: HERO_BANNERS_KEY } });
    const before = (row && parseBanners(row.value)) ?? originals;
    const after = change(before);
    await tx.siteSetting.update({
      where: { key: HERO_BANNERS_KEY },
      data: { value: after as unknown as Prisma.InputJsonValue, updatedBy: staff.email },
    });
    await tx.auditLog.create({
      data: {
        actor: staff.email,
        action: `home.banner.${action}`,
        entityType: 'site_setting',
        entityId: HERO_BANNERS_KEY,
        before: before as unknown as Prisma.InputJsonValue,
        after: after as unknown as Prisma.InputJsonValue,
      },
    });
    return { before, after };
  });
}

function newBannerId(): string {
  return `b-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`;
}

const createSchema = z.object(details);

export async function createBannerAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = `/${lang}/ops/banners`;

  await run(path, async () => {
    const parsed = createSchema.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')));
    if (!parsed.success) throw new OpsError('invalid');
    const input = parsed.data;
    const id = newBannerId();
    const desktop = await readImage(form, 'desktop', id);
    if (!desktop) throw new OpsError('bannerImage');
    const mobile = await readImage(form, 'mobile', id);
    const stored = await store([desktop, mobile]);
    try {
      await mutate(staff, 'create', (list) => {
        if (list.length >= MAX_HERO_BANNERS) throw new OpsError('bannersFull');
        return [
          ...list,
          {
            id,
            desktop: desktop.key,
            mobile: mobile?.key ?? null,
            alt: { en: input.altEn, si: input.altSi || undefined, ta: input.altTa || undefined },
            href: input.href,
            focus: input.focus,
          },
        ];
      });
    } catch (error) {
      await stored.cleanUp();
      throw error;
    }
  }, 'bannerAdded');
}

const updateSchema = z.object({ ...details, id: z.string().min(1).max(60), removeMobile: checkbox });

export async function updateBannerAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = `/${lang}/ops/banners`;

  await run(path, async () => {
    const parsed = updateSchema.safeParse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')));
    if (!parsed.success) throw new OpsError('invalid');
    const input = parsed.data;
    const desktop = await readImage(form, 'desktop', input.id);
    const mobile = input.removeMobile ? null : await readImage(form, 'mobile', input.id);
    const stored = await store([desktop, mobile]);
    let replaced: (string | null)[] = [];
    try {
      await mutate(staff, 'update', (list) => {
        const current = list.find((b) => b.id === input.id);
        if (!current) throw new OpsError('notFound');
        const nextMobile = input.removeMobile ? null : (mobile?.key ?? current.mobile);
        replaced = [desktop ? current.desktop : null, nextMobile !== current.mobile ? current.mobile : null];
        return list.map((b) =>
          b.id === input.id
            ? {
                ...b,
                desktop: desktop?.key ?? b.desktop,
                mobile: nextMobile,
                alt: { en: input.altEn, si: input.altSi || undefined, ta: input.altTa || undefined },
                href: input.href,
                focus: input.focus,
              }
            : b,
        );
      });
    } catch (error) {
      await stored.cleanUp();
      throw error;
    }
    await discard(replaced);
  }, 'bannerUpdated');
}

const moveSchema = z.object({ locale: opsLocale, id: z.string().min(1).max(60), direction: z.enum(['up', 'down']) });

export async function moveBannerAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = `/${lang}/ops/banners`;

  await run(path, async () => {
    const parsed = moveSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) throw new OpsError('invalid');
    const { id, direction } = parsed.data;
    await mutate(staff, 'move', (list) => {
      const from = list.findIndex((b) => b.id === id);
      if (from < 0) throw new OpsError('notFound');
      const to = direction === 'up' ? from - 1 : from + 1;
      if (to < 0 || to >= list.length) return list;
      const next = [...list];
      [next[from], next[to]] = [next[to]!, next[from]!];
      return next;
    });
  }, 'bannerMoved');
}

const deleteSchema = z.object({ locale: opsLocale, id: z.string().min(1).max(60) });

export async function deleteBannerAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = `/${lang}/ops/banners`;

  await run(path, async () => {
    const parsed = deleteSchema.safeParse(Object.fromEntries(form));
    if (!parsed.success) throw new OpsError('invalid');
    let removed: StoredBanner | undefined;
    await mutate(staff, 'delete', (list) => {
      removed = list.find((b) => b.id === parsed.data.id);
      if (!removed) throw new OpsError('notFound');
      return list.filter((b) => b.id !== parsed.data.id);
    });
    if (removed) await discard([removed.desktop, removed.mobile]);
  }, 'bannerDeleted');
}
