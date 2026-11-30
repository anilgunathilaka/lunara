'use server';

import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { normaliseSriLankanMobile, type QuoteLineInput } from '@/lib/commerce/cart-ref';
import { buildQuote } from '@/lib/commerce/quote';
import { MAX_INSTALMENTS, OFFICE_ITEM_ROWS, balanceOf, dateOnly, fillPlan, todayInSriLanka } from '@/lib/office/plan';
import { getPrisma } from '@/lib/prisma';
import { PAYMENT_METHODS, SALE_CHANNELS, SECTION_BASE, channelOf, type SaleChannel } from '@/lib/office/channels';
import { moveStock } from '@/lib/stock/movements';
import { OpsError, back, checkbox, langOf, run } from './flow';
import { requireStaffAction } from './staff';

/**
 * Office sales with instalment plans (docs/4-architecture.md §3.13).
 * Prices come from the shop's own resolver (buildQuote) — never typed in —
 * and any discount carries its reason. Stock leaves the same stock_item the
 * shop reads, through the ledger. Paid and outstanding are derived from
 * payments. Every write is staff-only, validated, transactional, audited.
 */

type Tx = Prisma.TransactionClient;

const MAX_UNITS = 20;
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));
/** A Facebook profile or page link (founder decision 2026-11-30); empty is fine. */
const facebookUrl = optionalText(300).refine((v) => v === null || /^https?:\/\/\S+$/i.test(v), { message: 'facebookUrl' });

/** Office sales: OFF- and six random characters. Facebook sales count up: FB-0001, FB-0002 … (founder decision 2026-11-30). */
const SALE_NUMBER = /^(OFF-[A-Z0-9]{6}|FB-\d{4,})$/;

async function saleNumber(channel: SaleChannel): Promise<string> {
  if (channel === 'facebook') {
    const [row] = await getPrisma().$queryRaw<{ last: number | null }[]>`
      select max(substring(number from 4)::int) as last from office_sale where number ~ '^FB-[0-9]+$'`;
    return `FB-${String((row?.last ?? 0) + 1).padStart(4, '0')}`;
  }
  let suffix = '';
  for (let i = 0; i < 6; i += 1) suffix += ALPHABET[randomInt(ALPHABET.length)];
  return `OFF-${suffix}`;
}

async function audit(tx: Tx, actor: string, action: string, entityId: string, after: Prisma.InputJsonValue, before?: Prisma.InputJsonValue, note?: string) {
  await tx.auditLog.create({ data: { actor, action, entityType: 'office_sale', entityId, after, before, note } });
}

const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

/** The section a form came from (founder decision 2026-11-30): Office sales or Facebook sales. */
const sectionPath = (lang: string, form: FormData) => `/${lang}${SECTION_BASE[channelOf(form.get('channel'))]}`;
const salePath = (lang: string, form: FormData) => `${sectionPath(lang, form)}/${encodeURIComponent(str(form, 'number'))}`;

/** Planned instalments from the form: due dates always; blank amounts share what the typed ones leave (fillPlan). */
function readPlan(form: FormData, total: number, soldOn: string): { seq: number; dueDate: Date; amount: number }[] {
  const count = Number(str(form, 'instalments'));
  if (!Number.isInteger(count) || count < 1 || count > MAX_INSTALMENTS) throw new OpsError('invalid');
  const dues: string[] = [];
  const amounts: (number | null)[] = [];
  for (let i = 1; i <= count; i += 1) {
    const due = day.safeParse(str(form, `due_${i}`));
    if (!due.success) throw new OpsError('invalid');
    dues.push(due.data);
    const raw = str(form, `amount_${i}`);
    if (raw === '') amounts.push(null);
    else {
      const n = Number(raw);
      if (!Number.isInteger(n) || n <= 0) throw new OpsError('invalid');
      amounts.push(n);
    }
  }
  // Due dates run forward from the sale.
  if (dues[0]! < soldOn || dues.some((d, i) => i > 0 && d < dues[i - 1]!)) throw new OpsError('planDates');
  const final = fillPlan(total, amounts);
  if (!final || final.reduce((n, a) => n + a, 0) !== total || final.some((a) => a <= 0)) throw new OpsError('planMismatch');
  return final.map((amount, i) => ({ seq: i + 1, dueDate: dateOnly(dues[i]!), amount }));
}

// ── New sale ──────────────────────────────────────────────────────────────

const saleSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  phone: z.string().max(20),
  address: optionalText(500),
  // Office or Facebook (founder decision 2026-11-30).
  channel: z.enum(SALE_CHANNELS),
  // Required on office sales (founder decision 2026-11-25); optional on Facebook ones.
  office: optionalText(120),
  facebookName: optionalText(120),
  facebookUrl,
  // Facebook sales are posted.
  deliveryAddress: optionalText(500),
  courier: optionalText(80),
  trackingNumber: optionalText(80),
  deliveryCharge: z.coerce.number().int().min(0).max(100_000),
  customerNote: optionalText(300),
  soldOn: day,
  discount: z.coerce.number().int().min(0).max(10_000_000),
  discountReason: optionalText(200),
  note: optionalText(500),
  firstPayment: z.coerce.number().int().min(0).max(10_000_000),
  firstMethod: z.enum(PAYMENT_METHODS),
  firstReference: optionalText(100),
});

export async function createOfficeSaleAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = `${sectionPath(lang, form)}/new`;
  const parsed = saleSchema.safeParse({
    ...Object.fromEntries(form),
    discount: str(form, 'discount') || 0,
    firstPayment: str(form, 'firstPayment') || 0,
    firstMethod: str(form, 'firstMethod') || 'cash',
    channel: str(form, 'channel') || 'office',
    deliveryCharge: str(form, 'deliveryCharge') || 0,
  });
  if (!parsed.success) back(path, { error: parsed.error.issues.some((i) => i.message === 'facebookUrl') ? 'facebookUrl' : 'invalid' });
  const input = parsed.data;
  const facebook = input.channel === 'facebook';
  // An office sale needs the office; a Facebook sale needs somewhere to post it.
  if (!facebook && (!input.office || input.office.length < 2)) back(path, { error: 'officeRequired' });
  const deliveryAddress = facebook ? (input.deliveryAddress ?? input.address) : null;
  if (facebook && !deliveryAddress) back(path, { error: 'deliveryRequired' });
  const phone = normaliseSriLankanMobile(input.phone);
  if (!phone) back(path, { error: 'phone' });
  const today = todayInSriLanka();
  if (input.soldOn > today) back(path, { error: 'invalid' });

  // Items: "listing:<id>" or "jacket:<id>", merged when repeated.
  const units = new Map<string, number>();
  for (let i = 0; i < OFFICE_ITEM_ROWS; i += 1) {
    const item = str(form, `item_${i}`);
    if (!item) continue;
    const qty = Number(str(form, `qty_${i}`) || 1);
    if (!/^(listing|jacket):[\w-]{1,100}$/.test(item) || !Number.isInteger(qty) || qty < 1 || qty > MAX_UNITS) back(path, { error: 'invalid' });
    units.set(item, (units.get(item) ?? 0) + qty);
  }
  if (units.size === 0 || [...units.values()].some((q) => q > MAX_UNITS)) back(path, { error: 'invalid' });
  const lines: QuoteLineInput[] = [...units].map(([item, quantity], i) => {
    const [kind, id] = item.split(':') as ['listing' | 'jacket', string];
    return { key: String(i), quantity, ref: kind === 'listing' ? { kind, listingId: id } : { kind, jacketColourwayId: id } };
  });

  await run(path, async () => {
    const prisma = getPrisma();
    // A number taken meanwhile (two saves at once): take the next one.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const number = await saleNumber(input.channel);
      try {
        await prisma.$transaction(async (tx) => {
          // The shop's own prices and availability: one source of truth.
          const { quote, resolved } = await buildQuote(tx, { lines });
          if (!quote.orderable) throw new OpsError('stock');
          const subtotal = quote.subtotal;
          if (input.discount > subtotal || (input.discount > 0 && !input.discountReason)) throw new OpsError('discount');
          // A Facebook sale's delivery charge is part of what the customer pays.
          const deliveryCharge = facebook ? input.deliveryCharge : 0;
          const total = subtotal - input.discount + deliveryCharge;
          const plan = readPlan(form, total, input.soldOn);
          if (input.firstPayment > total) throw new OpsError('overpay');

          const customer = await tx.officeCustomer.upsert({
            where: { phone: phone! },
            create: {
              name: input.customerName,
              phone: phone!,
              address: input.address,
              office: input.office,
              facebookName: input.facebookName,
              facebookUrl: input.facebookUrl,
              note: input.customerNote,
            },
            // Only what was given replaces what is on file.
            update: {
              name: input.customerName,
              ...(input.address ? { address: input.address } : {}),
              ...(input.office ? { office: input.office } : {}),
              ...(input.facebookName ? { facebookName: input.facebookName } : {}),
              ...(input.facebookUrl ? { facebookUrl: input.facebookUrl } : {}),
              ...(input.customerNote ? { note: input.customerNote } : {}),
            },
          });

          const sale = await tx.officeSale.create({
            data: {
              number,
              customerId: customer.id,
              soldOn: dateOnly(input.soldOn),
              subtotal,
              discount: input.discount,
              discountReason: input.discount > 0 ? input.discountReason : null,
              total,
              note: input.note,
              channel: input.channel,
              deliveryAddress,
              courier: facebook ? input.courier : null,
              trackingNumber: facebook ? input.trackingNumber : null,
              deliveryCharge,
              soldBy: staff.email,
              lines: {
                create: lines.map((line, i) => {
                  const r = resolved[i]!;
                  return {
                    kind: line.ref.kind,
                    listingId: line.ref.kind === 'listing' ? line.ref.listingId : null,
                    jacketColourwayId: r.jacketColourwayId,
                    sareeSku: r.sareeSku ?? null,
                    jacketSku: r.jacketSku,
                    title: line.ref.kind === 'listing' ? r.title : `${r.jacketMaterialName} · ${r.jacketColourName}`,
                    unitPrice: r.unitPrice,
                    quantity: line.quantity,
                  };
                }),
              },
              instalments: { create: plan },
              ...(input.firstPayment > 0
                ? {
                    payments: {
                      create: { amount: input.firstPayment, method: input.firstMethod, paidOn: dateOnly(input.soldOn), reference: input.firstReference, receivedBy: staff.email },
                    },
                  }
                : {}),
            },
          });

          // Stock leaves the same stock_item the shop reads, recorded in the ledger.
          const demand = new Map<string, number>();
          lines.forEach((line, i) => {
            for (const sku of [resolved[i]!.sareeSku, resolved[i]!.jacketSku]) if (sku) demand.set(sku, (demand.get(sku) ?? 0) + line.quantity);
          });
          for (const [sku, quantity] of [...demand].sort(([a], [b]) => a.localeCompare(b))) {
            if (!(await moveStock(tx, { sku, delta: -quantity, kind: 'office_sale', actor: staff.email, reference: number }))) throw new OpsError('stock');
          }

          await audit(tx, staff.email, 'office.sale.create', sale.number, {
            channel: input.channel,
            deliveryCharge,
            customer: customer.id,
            subtotal,
            discount: input.discount,
            discountReason: input.discountReason,
            total,
            instalments: plan.map((p) => ({ due: p.dueDate.toISOString().slice(0, 10), amount: p.amount })),
            firstPayment: input.firstPayment,
          });
        });
        return `${sectionPath(lang, form)}/${number}`;
      } catch (error) {
        // A clashing sale number: try another.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' && String(error.meta?.target ?? '').includes('number')) continue;
        throw error;
      }
    }
    throw new OpsError('conflict');
  }, 'saleRecorded');
}

// ── Delivery (Facebook sales) ─────────────────────────────────────────────

const deliverySchema = z.object({
  number: z.string().regex(SALE_NUMBER),
  deliveryAddress: z.string().trim().min(5).max(500),
  courier: optionalText(80),
  trackingNumber: optionalText(80),
});

/** Where a Facebook sale is posted, and by whom (founder decision 2026-11-30). The charge is fixed with the sale. */
export async function updateDeliveryAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = salePath(lang, form);
  const parsed = deliverySchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(path, { error: 'deliveryRequired' });
  const input = parsed.data;

  await run(path, async () => {
    await getPrisma().$transaction(async (tx) => {
      const sale = await tx.officeSale.findUnique({ where: { number: input.number } });
      if (!sale) throw new OpsError('notFound');
      if (sale.channel !== 'facebook') throw new OpsError('invalid');
      const after = { deliveryAddress: input.deliveryAddress, courier: input.courier, trackingNumber: input.trackingNumber };
      await tx.officeSale.update({ where: { id: sale.id }, data: after });
      await audit(tx, staff.email, 'office.sale.delivery', sale.number, after, { deliveryAddress: sale.deliveryAddress, courier: sale.courier, trackingNumber: sale.trackingNumber });
    });
  }, 'deliveryUpdated');
}

// ── Payments ──────────────────────────────────────────────────────────────

const paymentSchema = z.object({
  number: z.string().regex(SALE_NUMBER),
  amount: z.coerce.number().int().min(1).max(10_000_000),
  method: z.enum(PAYMENT_METHODS),
  paidOn: day,
  reference: optionalText(100),
  note: optionalText(300),
});

export async function recordPaymentAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = salePath(lang, form);
  const parsed = paymentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success || parsed.data.paidOn > todayInSriLanka()) back(path, { error: 'invalid' });
  const input = parsed.data;

  await run(path, async () => {
    await getPrisma().$transaction(async (tx) => {
      // Lock the sale row so two payments recorded at once can't both fit the same balance.
      await tx.$queryRaw`select id from office_sale where number = ${input.number} for update`;
      const sale = await tx.officeSale.findUnique({ where: { number: input.number }, include: { payments: true, instalments: true } });
      if (!sale) throw new OpsError('notFound');
      if (sale.status !== 'active') throw new OpsError('conflict');
      const { outstanding } = balanceOf(sale.total, sale.instalments, sale.payments, todayInSriLanka());
      if (input.amount > outstanding) throw new OpsError('overpay');
      const payment = await tx.officePayment.create({
        data: { saleId: sale.id, amount: input.amount, method: input.method, paidOn: dateOnly(input.paidOn), reference: input.reference, note: input.note, receivedBy: staff.email },
      });
      await audit(tx, staff.email, 'office.payment', sale.number, { payment: payment.id, amount: input.amount, method: input.method, paidOn: input.paidOn, outstandingAfter: outstanding - input.amount });
    });
  }, 'paymentRecorded');
}

const voidSchema = z.object({
  number: z.string().regex(SALE_NUMBER),
  paymentId: z.string().min(1).max(100),
  reason: z.string().trim().min(2).max(300),
});

export async function voidPaymentAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = salePath(lang, form);
  const parsed = voidSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(path, { error: 'invalid' });
  const input = parsed.data;

  await run(path, async () => {
    await getPrisma().$transaction(async (tx) => {
      const sale = await tx.officeSale.findUnique({ where: { number: input.number } });
      if (!sale) throw new OpsError('notFound');
      const { count } = await tx.officePayment.updateMany({
        where: { id: input.paymentId, saleId: sale.id, voidedAt: null },
        data: { voidedAt: new Date(), voidedBy: staff.email, voidReason: input.reason },
      });
      if (count !== 1) throw new OpsError('conflict');
      await audit(tx, staff.email, 'office.payment.void', sale.number, { payment: input.paymentId }, undefined, input.reason);
    });
  }, 'paymentVoided');
}

// ── Plan ──────────────────────────────────────────────────────────────────

export async function updatePlanAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = salePath(lang, form);
  const number = str(form, 'number');
  if (!SALE_NUMBER.test(number)) back(path, { error: 'invalid' });

  await run(path, async () => {
    await getPrisma().$transaction(async (tx) => {
      const sale = await tx.officeSale.findUnique({ where: { number }, include: { instalments: { orderBy: { seq: 'asc' } } } });
      if (!sale) throw new OpsError('notFound');
      if (sale.status !== 'active') throw new OpsError('conflict');
      const plan = readPlan(form, sale.total, sale.soldOn.toISOString().slice(0, 10));
      await tx.officeInstalment.deleteMany({ where: { saleId: sale.id } });
      await tx.officeInstalment.createMany({ data: plan.map((p) => ({ ...p, saleId: sale.id })) });
      const view = (rows: { dueDate: Date; amount: number }[]) => rows.map((p) => ({ due: p.dueDate.toISOString().slice(0, 10), amount: p.amount }));
      await audit(tx, staff.email, 'office.plan.update', sale.number, view(plan), view(sale.instalments));
    });
  }, 'planUpdated');
}

// ── Cancel ────────────────────────────────────────────────────────────────

const cancelSchema = z.object({
  number: z.string().regex(SALE_NUMBER),
  reason: z.string().trim().min(2).max(300),
  confirm: checkbox,
});

export async function cancelOfficeSaleAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = salePath(lang, form);
  const parsed = cancelSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success || !parsed.data.confirm) back(path, { error: 'invalid' });
  const input = parsed.data;

  await run(path, async () => {
    await getPrisma().$transaction(async (tx) => {
      const sale = await tx.officeSale.findUnique({ where: { number: input.number }, include: { lines: true } });
      if (!sale) throw new OpsError('notFound');
      // Only moves if nobody cancelled it first.
      const { count } = await tx.officeSale.updateMany({
        where: { id: sale.id, status: 'active' },
        data: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: staff.email, cancelReason: input.reason },
      });
      if (count !== 1) throw new OpsError('conflict');
      const units = new Map<string, number>();
      for (const line of sale.lines) for (const sku of [line.sareeSku, line.jacketSku]) if (sku) units.set(sku, (units.get(sku) ?? 0) + line.quantity);
      for (const [sku, quantity] of [...units].sort(([a], [b]) => a.localeCompare(b))) {
        await moveStock(tx, { sku, delta: quantity, kind: 'office_return', actor: staff.email, reference: sale.number, note: input.reason });
      }
      await audit(tx, staff.email, 'office.sale.cancel', sale.number, { status: 'cancelled' }, { status: 'active' }, input.reason);
    });
  }, 'saleCancelled');
}

// ── Customer details ──────────────────────────────────────────────────────

const customerSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(2).max(120),
  phone: z.string().max(20),
  address: optionalText(500),
  office: optionalText(120),
  facebookName: optionalText(120),
  facebookUrl,
  note: optionalText(300),
});

export async function updateOfficeCustomerAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const path = `${sectionPath(lang, form)}/customers/${encodeURIComponent(str(form, 'id'))}`;
  const parsed = customerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(path, { error: parsed.error.issues.some((i) => i.message === 'facebookUrl') ? 'facebookUrl' : 'invalid' });
  const input = parsed.data;
  const phone = normaliseSriLankanMobile(input.phone);
  if (!phone) back(path, { error: 'phone' });

  await run(path, async () => {
    await getPrisma().$transaction(async (tx) => {
      const before = await tx.officeCustomer.findUnique({ where: { id: input.id } });
      if (!before) throw new OpsError('notFound');
      if (phone !== before.phone && (await tx.officeCustomer.findUnique({ where: { phone: phone! } }))) throw new OpsError('phoneTaken');
      const data = { name: input.name, phone: phone!, address: input.address, office: input.office, facebookName: input.facebookName, facebookUrl: input.facebookUrl, note: input.note };
      await tx.officeCustomer.update({ where: { id: input.id }, data });
      await tx.auditLog.create({
        data: {
          actor: staff.email,
          action: 'office.customer.update',
          entityType: 'office_customer',
          entityId: input.id,
          before: { name: before.name, phone: before.phone, address: before.address, office: before.office, facebookName: before.facebookName, facebookUrl: before.facebookUrl, note: before.note },
          after: data,
        },
      });
    });
  }, 'customerUpdated');
}

// ── Delete customer ───────────────────────────────────────────────────────

const deleteCustomerSchema = z.object({ id: z.string().min(1).max(100) });

/**
 * Deletes an office customer who has no sales (founder decision 2026-11-27).
 * A customer with any sale — cancelled ones too — is kept, so sales,
 * payments and stock history stay whole; the database refuses it anyway
 * (office_sale.customer_id is ON DELETE RESTRICT). Audited with the details.
 */
export async function deleteOfficeCustomerAction(form: FormData): Promise<void> {
  const staff = await requireStaffAction();
  const lang = langOf(form);
  const list = `${sectionPath(lang, form)}/customers`;
  const parsed = deleteCustomerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) back(list, { error: 'invalid' });
  const { id } = parsed.data;

  await run(list, async () => {
    await getPrisma().$transaction(async (tx) => {
      const customer = await tx.officeCustomer.findUnique({ where: { id }, include: { _count: { select: { sales: true } } } });
      if (!customer) throw new OpsError('notFound');
      if (customer._count.sales > 0) throw new OpsError('customerHasSales');
      await tx.officeCustomer.delete({ where: { id } });
      await tx.auditLog.create({
        data: {
          actor: staff.email,
          action: 'office.customer.delete',
          entityType: 'office_customer',
          entityId: id,
          before: { name: customer.name, phone: customer.phone, office: customer.office, address: customer.address, note: customer.note },
        },
      });
    });
  }, 'customerDeleted');
}
