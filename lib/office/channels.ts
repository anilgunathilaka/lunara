/**
 * Where a sale was made and how it can be paid (founder decision 2026-11-30:
 * Facebook sales kept in the office sales system). Shared by forms, actions
 * and pages, so every list of methods is the same.
 */
export const SALE_CHANNELS = ['office', 'facebook'] as const;
export type SaleChannel = (typeof SALE_CHANNELS)[number];

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'cash_on_delivery', 'other'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export function isPaymentMethod(value: string): value is PaymentMethod {
  return (PAYMENT_METHODS as readonly string[]).includes(value);
}
