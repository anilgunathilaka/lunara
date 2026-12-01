'use server';

import { z } from 'zod';
import { getPrisma } from '@/lib/prisma';
import { RETURN_ADDRESS_KEY, SETTING_KEYS } from '@/lib/site/settings';
import { back, checkbox, langOf, opsLocale, run } from './flow';
import { requireStaffAction } from './staff';

const topSellSchema = z.object({ locale: opsLocale, visible: checkbox });

/** Show or hide the whole Top sell section on the home page (founder decision 2026-11-23). Audited. */
export async function homeTopSellAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = `/${lang}/ops/products`;
  const parsed = topSellSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(path, { error: 'invalid' });
  const { visible } = parsed.data;

  await run(path, async () => {
    await getPrisma().$transaction(async (tx) => {
      const key = SETTING_KEYS.homeTopSellVisible;
      const current = await tx.siteSetting.findUnique({ where: { key } });
      await tx.siteSetting.upsert({
        where: { key },
        create: { key, value: visible, updatedBy: staff.email },
        update: { value: visible, updatedBy: staff.email },
      });
      await tx.auditLog.create({
        data: { actor: staff.email, action: 'home.topSell', entityType: 'site_setting', entityId: key, before: { visible: current ? current.value !== false : true }, after: { visible } },
      });
    });
  }, 'homeSectionUpdated');
}

const returnAddressSchema = z.object({
  locale: opsLocale,
  number: z.string().regex(/^FB-\d{4,}$/),
  address: z.string().trim().max(300),
  phone: z.string().trim().max(30),
});

/** The return address printed on delivery slips (founder decision 2026-11-30). Empty removes it. Audited. */
export async function returnAddressAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const number = String(form.get('number') ?? '');
  const path = `/${lang}/ops/facebook/${/^FB-\d{4,}$/.test(number) ? number : 'FB-0001'}/slip`;
  const parsed = returnAddressSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(path, { error: 'invalid' });
  const after = { address: parsed.data.address, phone: parsed.data.phone };

  await run(path, async () => {
    await getPrisma().$transaction(async (tx) => {
      const key = RETURN_ADDRESS_KEY;
      const current = await tx.siteSetting.findUnique({ where: { key } });
      await tx.siteSetting.upsert({
        where: { key },
        create: { key, value: after, updatedBy: staff.email },
        update: { value: after, updatedBy: staff.email },
      });
      await tx.auditLog.create({
        data: { actor: staff.email, action: 'slip.returnAddress', entityType: 'site_setting', entityId: key, before: current?.value ?? undefined, after },
      });
    });
  }, 'returnAddressUpdated');
}
