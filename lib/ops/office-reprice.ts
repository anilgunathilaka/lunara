import 'server-only';
import { Prisma } from '@prisma/client';
import { applyPayments, balanceOf, shrinkPlan, todayInSriLanka } from '@/lib/office/plan';
import { resolvePairedPrice, resolveStandaloneJacketPrice } from '@/lib/pricing/resolve';

type Tx = Prisma.TransactionClient;

/**
 * Office sales follow a price drop (founder decision 2026-11-29). When a
 * saree's or a jacket's price is lowered, every active office sale that
 * still owes money and has that saree or jacket is repriced to the new
 * shop price, with its instalments shrunk to match. A price rise never
 * raises what a customer already agreed to pay, and a fully paid sale stays
 * as it was. A sale is left alone (and the audit says why) when the drop
 * would take its total below what has been paid or below its discount.
 * Runs inside the transaction that changes the price; returns how many
 * sales were repriced.
 */
export async function followPriceDrop(
  tx: Tx,
  actor: string,
  changed: { listingId?: string; jacketMaterialId?: string },
): Promise<number> {
  const lineFilter: Prisma.OfficeSaleLineWhereInput[] = [];
  if (changed.listingId) lineFilter.push({ listingId: changed.listingId });
  if (changed.jacketMaterialId) {
    const jackets = await tx.jacketColourway.findMany({ where: { materialId: changed.jacketMaterialId }, select: { id: true } });
    if (jackets.length > 0) lineFilter.push({ jacketColourwayId: { in: jackets.map((j) => j.id) } });
  }
  if (lineFilter.length === 0) return 0;

  const affected = await tx.officeSaleLine.findMany({ where: { OR: lineFilter, sale: { status: 'active' } }, select: { saleId: true } });
  const saleIds = [...new Set(affected.map((l) => l.saleId))].sort();
  if (saleIds.length === 0) return 0;
  // Lock the sales, so a payment recorded at the same moment can't slip past the checks.
  await tx.$queryRaw`select id from office_sale where id in (${Prisma.join(saleIds)}) for update`;

  const today = todayInSriLanka();
  let repriced = 0;
  for (const saleId of saleIds) {
    const sale = await tx.officeSale.findUniqueOrThrow({
      where: { id: saleId },
      include: { lines: true, instalments: { orderBy: { seq: 'asc' } }, payments: true },
    });
    if (sale.status !== 'active') continue;
    const balance = balanceOf(sale.total, sale.instalments, sale.payments, today);
    if (balance.outstanding <= 0) continue;

    // Today's shop price for each line, from the same price fields the shop reads.
    const prices = await Promise.all(
      sale.lines.map(async (line) => {
        const jacket = await tx.jacketColourway.findUnique({ where: { id: line.jacketColourwayId }, include: { material: true } });
        if (!jacket) return line.unitPrice;
        if (line.listingId) {
          const listing = await tx.curatedListing.findUnique({ where: { id: line.listingId }, select: { price: true } });
          return listing ? resolvePairedPrice({ sareePrice: listing.price, jacketPairingAddOn: jacket.material.pairingAddOn }) : line.unitPrice;
        }
        return resolveStandaloneJacketPrice({ standalonePrice: jacket.material.standalonePrice });
      }),
    );
    // Drops only.
    const nextPrices = sale.lines.map((line, i) => Math.min(line.unitPrice, prices[i]!));
    if (nextPrices.every((p, i) => p === sale.lines[i]!.unitPrice)) continue;

    const subtotal = sale.lines.reduce((n, line, i) => n + nextPrices[i]! * line.quantity, 0);
    // A Facebook sale's delivery charge stays part of the total (founder decision 2026-11-30).
    const total = subtotal - sale.discount + sale.deliveryCharge;
    const before = { subtotal: sale.subtotal, total: sale.total, lines: sale.lines.map((l) => l.unitPrice), instalments: sale.instalments.map((i) => i.amount) };
    const covered = applyPayments(sale.instalments, balance.paid, today).map((i) => i.covered);
    const plan = total >= balance.paid && sale.discount <= subtotal ? shrinkPlan(before.instalments, covered, total) : null;
    if (!plan) {
      await tx.auditLog.create({
        data: { actor, action: 'office.sale.repriceSkipped', entityType: 'office_sale', entityId: sale.number, before, note: 'Price drop not applied: the new total would be below what has been paid, or below the discount.' },
      });
      continue;
    }

    for (const [i, line] of sale.lines.entries()) {
      if (nextPrices[i] !== line.unitPrice) await tx.officeSaleLine.update({ where: { id: line.id }, data: { unitPrice: nextPrices[i]! } });
    }
    for (const [i, inst] of sale.instalments.entries()) {
      if (plan[i] !== inst.amount) await tx.officeInstalment.update({ where: { id: inst.id }, data: { amount: plan[i]! } });
    }
    await tx.officeSale.update({ where: { id: sale.id }, data: { subtotal, total } });
    await tx.auditLog.create({
      data: {
        actor,
        action: 'office.sale.reprice',
        entityType: 'office_sale',
        entityId: sale.number,
        before,
        after: { subtotal, total, lines: nextPrices, instalments: plan },
        note: 'Followed a price drop',
      },
    });
    repriced += 1;
  }
  return repriced;
}
