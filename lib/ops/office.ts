import 'server-only';
import { balanceOf, dayOf, todayInSriLanka } from '@/lib/office/plan';
import { getPrisma } from '@/lib/prisma';
import type { SaleChannel } from '@/lib/office/channels';
import { resolvePairedPrice, resolveStandaloneJacketPrice } from '@/lib/pricing/resolve';

/** Office sale reads (docs/4-architecture.md §3.13). Balances are always derived from payments. */

export const OFFICE_FILTERS = ['open', 'overdue', 'paid', 'cancelled', 'all'] as const;
export type OfficeFilter = (typeof OFFICE_FILTERS)[number];

const withMoney = { customer: true, instalments: { orderBy: { seq: 'asc' as const } }, payments: { orderBy: [{ paidOn: 'asc' as const }, { createdAt: 'asc' as const }] } };

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return dayOf(d);
}

/** The list, optionally only one channel (founder decision 2026-11-30: Office or Facebook). */
export async function officeSaleList(filter: OfficeFilter, channel?: SaleChannel) {
  const today = todayInSriLanka();
  const weekAhead = addDays(today, 7);
  const sales = await getPrisma().officeSale.findMany({
    relationLoadStrategy: 'join',
    where: channel ? { channel } : undefined,
    orderBy: [{ soldOn: 'desc' }, { createdAt: 'desc' }],
    include: withMoney,
  });
  const rows = sales.map((sale) => ({ sale, balance: balanceOf(sale.total, sale.instalments, sale.payments, today) }));
  const active = rows.filter((r) => r.sale.status === 'active');

  const shown = rows.filter(({ sale, balance }) => {
    switch (filter) {
      case 'open':
        return sale.status === 'active' && balance.outstanding > 0;
      case 'overdue':
        return sale.status === 'active' && balance.overdue > 0;
      case 'paid':
        return sale.status === 'active' && balance.outstanding <= 0;
      case 'cancelled':
        return sale.status === 'cancelled';
      default:
        return true;
    }
  });

  return {
    rows: shown,
    totals: {
      outstanding: active.reduce((n, r) => n + Math.max(0, r.balance.outstanding), 0),
      overdue: active.reduce((n, r) => n + r.balance.overdue, 0),
      overdueSales: active.filter((r) => r.balance.overdue > 0).length,
      dueThisWeek: active.reduce(
        (n, r) => n + r.balance.instalments.filter((i) => i.state !== 'paid' && i.state !== 'overdue' && dayOf(i.dueDate) <= weekAhead).reduce((m, i) => m + i.remaining, 0),
        0,
      ),
      openSales: active.filter((r) => r.balance.outstanding > 0).length,
      sold: active.reduce((n, r) => n + r.sale.total, 0),
      soldSales: active.length,
      received: active.reduce((n, r) => n + r.balance.paid, 0),
    },
  };
}

/**
 * Office sales totals (founder decision 2026-11-29): sold, received and
 * still owed, and the same split by saree, by office, by payment method and
 * by the month instalments fall due. Cancelled sales are left out
 * throughout. Every figure is derived from the sales and their payments.
 */
export async function officeSummary(channel: SaleChannel) {
  const today = todayInSriLanka();
  const weekAhead = addDays(today, 7);
  // One section at a time (founder decision 2026-11-30: Facebook sales fully apart).
  const sales = await getPrisma().officeSale.findMany({
    relationLoadStrategy: 'join',
    where: { status: 'active', channel },
    include: { ...withMoney, lines: true },
  });
  const rows = sales.map((sale) => ({ sale, balance: balanceOf(sale.total, sale.instalments, sale.payments, today) }));
  const owed = (b: { outstanding: number }) => Math.max(0, b.outstanding);
  // Each saree under its current shop name (a sale keeps the name it had when saved).
  const listingIds = [...new Set(sales.flatMap((s) => s.lines.map((l) => l.listingId)).filter((id): id is string => !!id))];
  const listingName = new Map(
    (await getPrisma().curatedListing.findMany({ where: { id: { in: listingIds } }, select: { id: true, name: true } })).map((l) => [l.id, l.name]),
  );

  type Group = { name: string; pieces: number; sales: number; sold: number; received: number; owed: number };
  const add = (map: Map<string, Group>, key: string, name: string, part: Omit<Group, 'name'>) => {
    const g = map.get(key) ?? { name, pieces: 0, sales: 0, sold: 0, received: 0, owed: 0 };
    g.pieces += part.pieces;
    g.sales += part.sales;
    g.sold += part.sold;
    g.received += part.received;
    g.owed += part.owed;
    map.set(key, g);
  };

  const bySaree = new Map<string, Group>();
  const byOffice = new Map<string, Group & { customers: Set<string> }>();
  const byMethod = new Map<string, { count: number; amount: number }>();
  const byMonth = new Map<string, number>();
  for (const { sale, balance } of rows) {
    // A sale's money is shared across its lines by value, so the parts add up to the sale.
    const lineValues = sale.lines.map((l) => l.unitPrice * l.quantity);
    const linesTotal = lineValues.reduce((n, v) => n + v, 0) || 1;
    sale.lines.forEach((line, i) => {
      const share = lineValues[i]! / linesTotal;
      add(bySaree, line.listingId ?? `jacket:${line.jacketColourwayId}`, (line.listingId && listingName.get(line.listingId)) || line.title, {
        pieces: line.quantity,
        sales: 1,
        sold: Math.round(sale.total * share),
        received: Math.round(balance.paid * share),
        owed: Math.round(owed(balance) * share),
      });
    });
    // Facebook sales are not made at an office: no office split for them.
    const officeName = sale.channel === 'facebook' ? null : sale.customer.office?.trim() || '—';
    const officeKey = officeName?.toLowerCase() ?? '';
    const office = officeName === null ? null : (byOffice.get(officeKey) ?? { name: officeName, pieces: 0, sales: 0, sold: 0, received: 0, owed: 0, customers: new Set<string>() });
    office?.customers.add(sale.customerId);
    if (office) byOffice.set(officeKey, office);
    if (office) add(byOffice as unknown as Map<string, Group>, officeKey, office.name, {
      pieces: sale.lines.reduce((n, l) => n + l.quantity, 0),
      sales: 1,
      sold: sale.total,
      received: balance.paid,
      owed: owed(balance),
    });
    for (const p of sale.payments) {
      if (p.voidedAt) continue;
      const m = byMethod.get(p.method) ?? { count: 0, amount: 0 };
      m.count += 1;
      m.amount += p.amount;
      byMethod.set(p.method, m);
    }
    for (const inst of balance.instalments) {
      if (inst.remaining <= 0) continue;
      const month = dayOf(inst.dueDate).slice(0, 7);
      byMonth.set(month, (byMonth.get(month) ?? 0) + inst.remaining);
    }
  }

  const sold = rows.reduce((n, r) => n + r.sale.total, 0);
  const received = rows.reduce((n, r) => n + r.balance.paid, 0);
  const byValue = <T extends { sold: number; name: string }>(list: T[]) => list.sort((a, b) => b.sold - a.sold || a.name.localeCompare(b.name));
  return {
    totals: {
      sold,
      sales: rows.length,
      pieces: rows.reduce((n, r) => n + r.sale.lines.reduce((m, l) => m + l.quantity, 0), 0),
      customers: new Set(rows.map((r) => r.sale.customerId)).size,
      received,
      outstanding: rows.reduce((n, r) => n + owed(r.balance), 0),
      openSales: rows.filter((r) => r.balance.outstanding > 0).length,
      paidSales: rows.filter((r) => r.balance.outstanding <= 0).length,
      overdue: rows.reduce((n, r) => n + r.balance.overdue, 0),
      overdueSales: rows.filter((r) => r.balance.overdue > 0).length,
      dueThisWeek: rows.reduce(
        (n, r) => n + r.balance.instalments.filter((i) => i.state !== 'paid' && i.state !== 'overdue' && dayOf(i.dueDate) <= weekAhead).reduce((m, i) => m + i.remaining, 0),
        0,
      ),
    },
    bySaree: byValue([...bySaree.values()]),
    byOffice: byValue([...byOffice.values()].map(({ customers, ...g }) => ({ ...g, customers: customers.size }))),
    byMethod: [...byMethod.entries()].map(([method, m]) => ({ method, ...m })).sort((a, b) => b.amount - a.amount),
    byMonth: [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, amount]) => ({ month, amount })),
  };
}

export async function officeSaleDetail(number: string) {
  const sale = await getPrisma().officeSale.findUnique({ relationLoadStrategy: 'join', where: { number }, include: { ...withMoney, lines: true } });
  if (!sale) return null;
  const today = todayInSriLanka();
  return { sale, balance: balanceOf(sale.total, sale.instalments, sale.payments, today), today };
}

/** A customer and their sales in one section (founder decision 2026-11-30); the details are shared. */
export async function officeCustomerDetail(id: string, channel: SaleChannel) {
  const customer = await getPrisma().officeCustomer.findUnique({
    relationLoadStrategy: 'join',
    where: { id },
    include: {
      sales: { where: { channel }, orderBy: [{ soldOn: 'desc' }, { createdAt: 'desc' }], include: { instalments: true, payments: true } },
      _count: { select: { sales: true } },
    },
  });
  if (!customer) return null;
  const today = todayInSriLanka();
  const sales = customer.sales.map((sale) => ({ sale, balance: balanceOf(sale.total, sale.instalments, sale.payments, today) }));
  const active = sales.filter((s) => s.sale.status === 'active');
  return {
    customer,
    sales,
    // Any sale at all, in either section: only a customer with none can be deleted.
    deletable: customer._count.sales === 0,
    totals: {
      bought: active.reduce((n, s) => n + s.sale.total, 0),
      paid: active.reduce((n, s) => n + s.balance.paid, 0),
      outstanding: active.reduce((n, s) => n + Math.max(0, s.balance.outstanding), 0),
    },
  };
}

/**
 * One section's customers (founder decision 2026-11-30): those with a sale
 * there, and those with no sale yet who belong there (a Facebook profile
 * and no office). Optionally only one office (matched without regard to
 * case, so "Dialog" and "dialog" are the same office).
 */
export async function officeCustomerList(channel: SaleChannel, office?: string) {
  const today = todayInSriLanka();
  const facebookOnly = { office: null, OR: [{ facebookName: { not: null } }, { facebookUrl: { not: null } }] };
  const customers = await getPrisma().officeCustomer.findMany({
    relationLoadStrategy: 'join',
    where: {
      AND: [
        office ? { office: { equals: office, mode: 'insensitive' as const } } : {},
        { OR: [{ sales: { some: { channel } } }, { sales: { none: {} }, ...(channel === 'facebook' ? facebookOnly : { NOT: facebookOnly }) }] },
      ],
    },
    orderBy: { name: 'asc' },
    include: { sales: { where: { status: 'active', channel }, include: { instalments: true, payments: true } }, _count: { select: { sales: true } } },
  });
  return customers.map((c) => {
    const balances = c.sales.map((s) => balanceOf(s.total, s.instalments, s.payments, today));
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      office: c.office,
      facebookName: c.facebookName,
      sales: c.sales.length,
      // Same rule as the customer page: active sales only, cancelled ones don't count.
      bought: c.sales.reduce((n, s) => n + s.total, 0),
      // Any sale at all, cancelled ones too: only a customer with none can be deleted.
      deletable: c._count.sales === 0,
      outstanding: balances.reduce((n, b) => n + Math.max(0, b.outstanding), 0),
      overdue: balances.reduce((n, b) => n + b.overdue, 0),
    };
  });
}

/** Every office named on a customer, once each (case-insensitive), A–Z: the filter and form suggestions. */
export async function officeNames(): Promise<string[]> {
  const rows = await getPrisma().officeCustomer.findMany({ where: { office: { not: null } }, select: { office: true }, distinct: ['office'] });
  const byKey = new Map<string, string>();
  for (const { office } of rows) {
    const name = office!.trim();
    if (name && !byKey.has(name.toLowerCase())) byKey.set(name.toLowerCase(), name);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}

/** What can be sold in the office: the live shop products and jackets, at their shop prices. */
export async function officeItemOptions() {
  const prisma = getPrisma();
  const [listings, jackets] = await Promise.all([
    prisma.curatedListing.findMany({
      relationLoadStrategy: 'join',
      where: { active: true, sareeColourway: { active: true }, jacketColourway: { active: true } },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      include: { sareeColourway: { include: { price: true, stock: true } }, jacketColourway: { include: { material: true, stock: true } } },
    }),
    prisma.jacketColourway.findMany({
      relationLoadStrategy: 'join',
      where: { active: true, material: { active: true } },
      orderBy: [{ material: { sortOrder: 'asc' } }, { id: 'asc' }],
      include: { material: true, stock: true },
    }),
  ]);
  return {
    sarees: listings.map((l) => ({
      value: `listing:${l.id}`,
      name: l.name,
      price: resolvePairedPrice({ sareePrice: l.price, jacketPairingAddOn: l.jacketColourway.material.pairingAddOn }),
      available: Math.min(l.sareeColourway.stock.quantity, l.jacketColourway.stock.quantity),
    })),
    jackets: jackets.map((j) => ({
      value: `jacket:${j.id}`,
      name: `${j.material.name} · ${j.colourName}`,
      price: resolveStandaloneJacketPrice({ standalonePrice: j.material.standalonePrice }),
      available: j.stock.quantity,
    })),
  };
}

/** Units sold per SKU in one section (sales not cancelled), for the inventory page. */
export async function soldInOfficeBySku(channel: SaleChannel): Promise<Map<string, number>> {
  const rows = await getPrisma().$queryRaw<{ sku: string; units: bigint }[]>`
    select sku, sum(quantity)::bigint as units from (
      select l."sareeSku" as sku, l.quantity from office_sale_line l join office_sale s on s.id = l."saleId"
        where s.status = 'active' and s.channel = ${channel}::"SaleChannel" and l."sareeSku" is not null
      union all
      select l."jacketSku" as sku, l.quantity from office_sale_line l join office_sale s on s.id = l."saleId"
        where s.status = 'active' and s.channel = ${channel}::"SaleChannel"
    ) x group by sku`;
  return new Map(rows.map((r) => [r.sku, Number(r.units)]));
}
