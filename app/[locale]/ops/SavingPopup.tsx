'use client';

import { useEffect, useId, useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { useTranslations } from 'next-intl';

/**
 * Put inside an admin <form>: while the form is being saved, a popup with a
 * moving progress bar covers the page (founder decision 2026-12-03), so
 * nobody clicks again or leaves mid-save. It cannot be dismissed; it closes
 * by itself when the save returns, and the outcome opens as a FlashPopup.
 * Work that is not a form save (photo uploads) passes `open` and its own
 * `title` instead.
 */
export function SavingPopup({ open, title }: { open?: boolean; title?: string } = {}) {
  const t = useTranslations('ops.popup');
  const status = useFormStatus();
  const pending = open ?? status.pending;
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (pending && !dialog.open) dialog.showModal();
    if (!pending && dialog.open) dialog.close();
  }, [pending]);

  return (
    <dialog ref={ref} className="ops-popup" aria-labelledby={titleId} onCancel={(event) => event.preventDefault()}>
      <p id={titleId} className="ops-popup-title" role="status">
        {title ?? t('saving')}
      </p>
      <div className="ops-progress" role="progressbar" aria-labelledby={titleId}>
        <span className="ops-progress-bar" />
      </div>
      <p className="field-message">{t('savingHint')}</p>
    </dialog>
  );
}
