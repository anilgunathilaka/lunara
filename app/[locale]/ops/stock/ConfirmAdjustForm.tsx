'use client';

import type { ReactNode } from 'react';
import { adjustStockAction } from '@/lib/ops/actions';
import { SavingPopup } from '../SavingPopup';

interface ConfirmAdjustFormProps {
  className: string;
  itemName: string;
  /** Stock on hand when the page was drawn. */
  quantity: number;
  labels: {
    add: string; // "Add {amount} to {item}?"
    remove: string; // "Remove {amount} from {item}?"
    stock: string; // "Stock: {from} → {to}"
    reason: string; // "Reason: {reason}"
  };
  children: ReactNode;
}

const fill = (pattern: string, values: Record<string, string | number>) =>
  pattern.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));

/**
 * A stock adjustment form that asks first (founder decision 2026-11-29,
 * after several adjustments saved by mistake): "Add 3 to Azzura Royale
 * Blouse? Stock: 3 → 6. Reason: …". Cancel and nothing is sent. Without
 * JavaScript the form still works, as before.
 */
export function ConfirmAdjustForm({ className, itemName, quantity, labels, children }: ConfirmAdjustFormProps) {
  return (
    <form
      action={adjustStockAction}
      className={className}
      onSubmit={(event) => {
        const form = event.currentTarget;
        const value = (name: string) => String((form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? '').trim();
        const amount = Number(value('amount'));
        if (!Number.isInteger(amount) || amount < 1) return; // the browser's own checks speak first
        const removing = value('direction') === 'remove';
        const after = quantity + (removing ? -amount : amount);
        const message = [
          fill(removing ? labels.remove : labels.add, { amount, item: itemName }),
          fill(labels.stock, { from: quantity, to: after }),
          fill(labels.reason, { reason: value('reason') }),
        ].join('\n');
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      <SavingPopup />
      {children}
    </form>
  );
}
