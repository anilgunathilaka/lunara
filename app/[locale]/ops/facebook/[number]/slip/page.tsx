import { notFound, redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { officeSaleDetail } from '@/lib/ops/office';
import { requireStaffPage } from '@/lib/ops/staff';
import { SECTION_BASE } from '@/lib/office/channels';
import { formatDate } from '@/lib/format/date';
import { formatPriceLKR } from '@/lib/pricing/format';
import { PrintButton } from './PrintButton';

const SLIP_LOCALES = ['en', 'si', 'ta'] as const;

/**
 * A printable delivery slip for a Facebook sale (founder decision
 * 2026-11-30): the FB number large, who it goes to, what is in it and what
 * to collect on delivery. "Ships unstitched" is printed in all three
 * languages, from the approved checkout wording, so it is in the parcel
 * (CLAUDE.md non-negotiable).
 */
export default async function OpsFacebookSlipPage({ params }: { params: Promise<{ locale: string; number: string }> }) {
  const { locale, number } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/facebook/${number}/slip`);
  const [found, t, ...unstitched] = await Promise.all([
    officeSaleDetail(number),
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

      <article className="ops-slip" aria-label={t('slipTitle')}>
        <header className="ops-slip-head">
          <p className="ops-slip-brand">Lunara Sarees</p>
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
      </article>
    </div>
  );
}
