'use client';

import { Trash2 } from 'lucide-react';
import { Button } from '@/components/primitives/Button';
import { deleteBannerAction } from '@/lib/ops/banner-actions';
import { SavingPopup } from '../SavingPopup';

/** Deletes a home banner after the browser's own confirmation. */
export function DeleteBannerButton({ id, locale, label, confirmText }: { id: string; locale: string; label: string; confirmText: string }) {
  return (
    <form
      action={deleteBannerAction}
      onSubmit={(event) => {
        if (!window.confirm(confirmText)) event.preventDefault();
      }}
    >
      <SavingPopup />
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="danger" size="sm">
        <Trash2 className="icon icon-inline" aria-hidden="true" />
        {label}
      </Button>
    </form>
  );
}
