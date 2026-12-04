import { notFound, redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { officeSaleDetail } from '@/lib/ops/office';
import { requireStaffPage } from '@/lib/ops/staff';
import { SECTION_BASE } from '@/lib/office/channels';
import { formatDate } from '@/lib/format/date';
import { formatPriceLKR } from '@/lib/pricing/format';
import { getReturnAddress } from '@/lib/site/settings';
import { returnAddressAction } from '@/lib/ops/home-actions';
import { Button } from '@/components/primitives/Button';
import { OpsFlash, SavingPopup, type OpsSearchParams } from '../../../shared';
import { PrintButton } from './PrintButton';

// English only on paper (founder decision 2026-12-01).
const SLIP_LOCALES = ['en'] as const;

/**
 * A printable delivery slip for a Facebook sale (founder decision
 * 2026-11-30): the FB number large, who it goes to, what is in it and what
 * to collect on delivery. "Ships unstitched" is printed in English,
 * from the approved checkout wording, so it is in the parcel
 * (CLAUDE.md non-negotiable).
 */
export default async function OpsFacebookSlipPage({ params, searchParams }: { params: Promise<{ locale: string; number: string }>; searchParams: OpsSearchParams }) {
  const { locale, number } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/facebook/${number}/slip`);
  const [found, from, query, t, ...unstitched] = await Promise.all([
    officeSaleDetail(number),
    getReturnAddress(),
    searchParams,
    getTranslations('ops.office'),
    ...SLIP_LOCALES.map((l) => getTranslations({ locale: l, namespace: 'commerce.unstitched' })),
  ]);
  if (!found) notFound();
  const { sale, balance } = found;
  // Office sales are not posted: their page has no slip.
  if (sale.channel !== 'facebook') redirect(`/${locale}${SECTION_BASE.office}/${sale.number}`);
  const collect = sale.status === 'active' ? Math.max(0, balance.outstanding) : 0;
  const address = sale.deliveryAddress ?? sale.customer.address ?? '—';

  return (
    <div className="flex flex-col gap-4">
      <div className="ops-slip-actions ops-inline-form">
        <Link href={`/ops/facebook/${sale.number}`} className="focus-ring field-message">
          ← {t('slipBack')}
        </Link>
        <PrintButton label={t('slipPrint')} />
      </div>
      <div className="ops-slip-actions">
        <OpsFlash searchParams={query} popup />
      </div>

      <article className="ops-slip" aria-label={t('slipTitle')}>
        <header className="ops-slip-head">
          {/* eslint-disable-next-line @next/next/no-img-element -- a plain image prints reliably */}
          <img src="/brand/lunara-logo.webp" alt="Lunara Sarees" width={560} height={156} className="ops-print-logo" />
          <p className="ops-slip-muted">lunarasarees.com</p>
        </header>

        <p className="ops-slip-number">{sale.number}</p>
        <p className="ops-slip-muted">{formatDate(sale.soldOn, locale)}</p>

        <section className="ops-slip-block" aria-labelledby="slip-to">
          <h2 id="slip-to" className="ops-slip-label">
            {t('slipTo')}
          </h2>
          <p className="ops-slip-name">{sale.customer.name}</p>
          <p>{sale.customer.phone}</p>
          <p className="ops-slip-address">{address}</p>
        </section>

        {(sale.courier || sale.trackingNumber) && (
          <p className="ops-slip-block">
            {t('courier')}: {sale.courier ?? '—'} · {t('trackingNumber')}: {sale.trackingNumber ?? '—'}
          </p>
        )}

        <section className="ops-slip-block" aria-labelledby="slip-items">
          <h2 id="slip-items" className="ops-slip-label">
            {t('items')}
          </h2>
          <ul className="ops-slip-items">
            {sale.lines.map((line) => (
              <li key={line.id}>
                {line.title} × {line.quantity}
              </li>
            ))}
          </ul>
        </section>

        <p className="ops-slip-collect">{collect > 0 ? t('slipCollect', { amount: formatPriceLKR(collect) }) : t('slipPaid')}</p>

        <ul className="ops-slip-unstitched" aria-label={t('slipUnstitched')}>
          {unstitched.map((tl, i) => (
            <li key={SLIP_LOCALES[i]} lang={SLIP_LOCALES[i]}>
              {tl('message')}
            </li>
          ))}
        </ul>

        {(from.address || from.phone) && (
          <section className="ops-slip-block ops-slip-return" aria-labelledby="slip-from">
            <h2 id="slip-from" className="ops-slip-label">
              {t('slipReturn')}
            </h2>
            <p>Lunara Sarees</p>
            {from.address && <p className="ops-slip-address">{from.address}</p>}
            {from.phone && <p>{from.phone}</p>}
          </section>
        )}
      </article>

      {/* The return address, shared by every slip; never printed itself. */}
      <details className="ops-slip-actions" open={!from.address}>
        <summary className="text-link">{t('slipReturnEdit')}</summary>
        <form action={returnAddressAction} className="ops-form">
          <SavingPopup />
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="number" value={sale.number} />
          <p className="field-message">{t('slipReturnNote')}</p>
          <label className="field-label" htmlFor="return-address">
            {t('slipReturnAddress')}
          </label>
          <textarea id="return-address" name="address" className="input" rows={3} maxLength={300} defaultValue={from.address} />
          <label className="field-label" htmlFor="return-phone">
            {t('slipReturnPhone')}
          </label>
          <input id="return-phone" name="phone" type="tel" inputMode="tel" className="input" maxLength={30} defaultValue={from.phone} />
          <div>
            <Button type="submit" variant="secondary">
              {t('slipReturnSave')}
            </Button>
          </div>
        </form>
      </details>
    </div>
  );
}
