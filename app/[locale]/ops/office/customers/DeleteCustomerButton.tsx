'use client';

import { Trash2 } from 'lucide-react';
import { Button } from '@/components/primitives/Button';
import { deleteOfficeCustomerAction } from '@/lib/ops/office-actions';
import type { SaleChannel } from '@/lib/office/channels';
import { SavingPopup } from '../../SavingPopup';

/**
 * Deletes an office customer who has no sales, after the browser's own
 * confirmation (founder decision 2026-11-27). The server checks again.
 */
export function DeleteCustomerButton({
  id,
  locale,
  channel,
  label,
  confirmText,
  ariaLabel,
  size = 'sm',
}: {
  id: string;
  locale: string;
  channel: SaleChannel;
  label: string;
  confirmText: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <form
      action={deleteOfficeCustomerAction}
      onSubmit={(event) => {
        if (!window.confirm(confirmText)) event.preventDefault();
      }}
    >
      <SavingPopup />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="channel" value={channel} />
      <Button type="submit" variant="danger" size={size} aria-label={ariaLabel}>
        <Trash2 className="icon icon-inline" aria-hidden="true" />
        {label}
      </Button>
    </form>
  );
}
