import type { OrderStatus, PaymentMethod } from '@prisma/client';

/**
 * Whether an online order's money has been received, read from its status
 * (online orders keep no payment records of their own). Shared by the
 * invoice and the sales & profit page so they never disagree.
 */

/** Statuses after the money for a prepaid order has been confirmed. */
const PREPAID_PAID: ReadonlySet<OrderStatus> = new Set(['confirmed', 'packed', 'dispatched', 'delivered', 'return_requested', 'refunded', 'exchanged']);
/** Statuses after a cash-on-delivery parcel was handed over and paid for. */
const COD_PAID: ReadonlySet<OrderStatus> = new Set(['delivered', 'return_requested', 'refunded', 'exchanged']);

export function isOrderPaid(status: OrderStatus, method: PaymentMethod): boolean {
  if (status === 'cancelled') return false;
  return (method === 'cod' ? COD_PAID : PREPAID_PAID).has(status);
}
