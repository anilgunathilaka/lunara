import 'server-only';
import type { OrderStatus } from '@prisma/client';
import { totalCost } from '@/lib/costing/cost';
import { isOrderPaid } from '@/lib/ops/paid';
import { getPrisma } from '@/lib/prisma';

/**
 * Sales & profit (founder decision 2026-12-01): everything sold, what has
 * been paid, what is still due, what it cost and the profit, for online
 * orders, office sales and Facebook sales. Read from the same records the
 * other ops pages read; nothing is stored twice.
 *
 * - Sales: online orders that were not cancelled or refunded, and office and
 *   Facebook sales that were not cancelled. Delivery charges included.
 * - Paid: office and Facebook payments not voided; an online order counts as
 *   paid by its status (lib/ops/paid.ts).
 * - Cost and profit: goods only. Profit is the goods sold (after any
 *   discount, without delivery) less the cost entered for each saree and
 *   jacket (docs/4-architecture.md §3.11). Courier costs are not recorded,
 *   so delivery stays out of profit. Cost is today's entered cost.
 *   A sale with any item that has no cost entered is left out of cost and
 *   profit, and counted, rather than treated as free.
 */

const NOT_SALES: ReadonlySet<OrderStatus> = new Set(['cancelled', 'refunded']);

export const FINANCE_CHANNELS = ['online', 'office', 'facebook'] as const;
export type FinanceChannel = (typeof FINANCE_CHANNELS)[number];

export interface FinanceTotals {
  /** Number of sales. */
  count: number;
  sales: number;
  paid: number;
  due: number;
  cost: number;
  profit: number;
  /** Goods sold, for the sales whose cost is known: the base of the margin. */
  costedGoods: number;
  /** Sales left out of cost and profit because an item has no cost entered. */
  missingCost: number;
}

function empty(): FinanceTotals {
  return { count: 0, sales: 0, paid: 0, due: 0, cost: 0, profit: 0, costedGoods: 0, missingCost: 0 };
}

interface SaleFigures {
  total: number;
  paid: number;
  goods: number;
  lines: { sareeSku: string | null; jacketSku: string; quantity: number }[];
}

/** Profit as a whole percent of the goods it was made on; null with nothing costed. */
export function marginPercent(t: FinanceTotals): number | null {
  return t.costedGoods > 0 ? Math.round((t.profit / t.costedGoods) * 100) : null;
}

const MS_PER_DAY = 86_400_000;

/** Sales & profit over the last `days` days (null: all time), by channel and in all. */
export async function financeSnapshot(days: number | null) {
  const prisma = getPrisma();
  const since = days === null ? null : new Date(Date.now() - days * MS_PER_DAY);
  const lineSelect = { select: { sareeSku: true, jacketSku: true, quantity: true } } as const;
  const [orders, sales] = await Promise.all([
    prisma.order.findMany({
      where: { status: { notIn: [...NOT_SALES] }, ...(since ? { createdAt: { gte: since } } : {}) },
      select: { status: true, paymentMethod: true, subtotal: true, total: true, lines: lineSelect },
    }),
    prisma.officeSale.findMany({
      where: { status: 'active', ...(since ? { soldOn: { gte: since } } : {}) },
      select: {
        channel: true,
        total: true,
        deliveryCharge: true,
        lines: lineSelect,
        payments: { where: { voidedAt: null }, select: { amount: true } },
      },
    }),
  ]);

  // Every SKU sold, and its entered cost.
  const skus = new Set<string>();
  for (const sale of [...orders, ...sales]) {
    for (const line of sale.lines) {
      skus.add(line.jacketSku);
      if (line.sareeSku) skus.add(line.sareeSku);
    }
  }
  const costRows = skus.size > 0 ? await prisma.productCost.findMany({ where: { sku: { in: [...skus] } } }) : [];
  const unitCost = new Map(costRows.map((row) => [row.sku, totalCost(row)]));

  const byChannel: Record<FinanceChannel, FinanceTotals> = { online: empty(), office: empty(), facebook: empty() };

  function add(into: FinanceTotals, sale: SaleFigures) {
    into.count += 1;
    into.sales += sale.total;
    into.paid += sale.paid;
    into.due += Math.max(0, sale.total - sale.paid);
    let cost = 0;
    for (const line of sale.lines) {
      const jacket = unitCost.get(line.jacketSku);
      const saree = line.sareeSku ? unitCost.get(line.sareeSku) : 0;
      if (jacket === undefined || saree === undefined) {
        into.missingCost += 1;
        return;
      }
      cost += (jacket + saree) * line.quantity;
    }
    into.cost += cost;
    into.costedGoods += sale.goods;
    into.profit += sale.goods - cost;
  }

  for (const order of orders) {
    add(byChannel.online, {
      total: order.total,
      paid: isOrderPaid(order.status, order.paymentMethod) ? order.total : 0,
      goods: order.subtotal,
      lines: order.lines,
    });
  }
  for (const sale of sales) {
    const paid = sale.payments.reduce((n, p) => n + p.amount, 0);
    add(byChannel[sale.channel], {
      total: sale.total,
      paid: Math.min(paid, sale.total),
      goods: sale.total - sale.deliveryCharge,
      lines: sale.lines,
    });
  }

  const all = empty();
  for (const channel of FINANCE_CHANNELS) {
    for (const key of Object.keys(all) as (keyof FinanceTotals)[]) all[key] += byChannel[channel][key];
  }
  return { since, byChannel, all };
}
