'use client';

import { useEffect, useRef } from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

/**
 * The outcome of an admin save as a popup (founder decision 2026-12-03),
 * with an icon so it never relies on colour. OK or Esc closes it, and the
 * ?saved= / ?error= note leaves the address, so a refresh does not show it
 * again. OpsFlash gives it a new key on every render, so a second save with
 * the same outcome opens it again.
 */
export function FlashPopup({ tone, message }: { tone: 'success' | 'error'; message: string }) {
  const t = useTranslations('ops.popup');
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const forget = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete('saved');
    url.searchParams.delete('error');
    window.history.replaceState(window.history.state, '', url);
  };

  const Icon = tone === 'success' ? CheckCircle2 : AlertCircle;
  return (
    <dialog ref={ref} className={`ops-popup ops-popup-${tone}`} aria-labelledby="ops-flash-title" onClose={forget}>
      <p id="ops-flash-title" className="ops-popup-title" role={tone === 'error' ? 'alert' : 'status'}>
        <Icon aria-hidden="true" className="ops-flash-icon" />
        {message}
      </p>
      <form method="dialog" className="ops-popup-actions">
        <button type="submit" className="btn focus-ring btn-primary btn-md" autoFocus>
          {t('ok')}
        </button>
      </form>
    </dialog>
  );
}
