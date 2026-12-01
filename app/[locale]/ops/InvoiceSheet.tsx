import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { formatDate } from '@/lib/format/date';
import { formatPriceLKR } from '@/lib/pricing/format';
import { getReturnAddress } from '@/lib/site/settings';
import { PrintButton } from './facebook/[number]/slip/PrintButton';

// English only on paper (founder decision 2026-12-01).
const LOCALES = ['en'] as const;

export interface InvoiceLine {
  key: string;
  title: string;
  detail?: string;
  quantity: number;
  unitPrice: number;
}

export interface InvoiceProps {
  locale: string;
  /** The order or sale number: an invoice always matches its sale (founder decision 2026-11-30). */
  number: string;
  date: Date;
  backHref: string;
  customer: { name: string; phone: string; email?: string | null; address: string };
  lines: InvoiceLine[];
  /** Subtotal and anything added or taken off, in order; negative amounts are reductions. */
  rows: { label: string; amount: number }[];
  total: number;
  paid: number;
  due: number;
  /** What the amount due is: to pay on delivery, awaiting payment, balance. */
  dueLabel: string;
  payment: string;
  cancelled: boolean;
  /** Instalments still to pay, for a sale on a plan. */
  schedule?: { due: Date; amount: number }[];
}

/**
 * A printable A4 invoice (founder decision 2026-11-30), shared by online
 * orders and Facebook sales. Seller details are the return address saved
 * for delivery slips. "Ships unstitched" is printed in English
 * from the approved wording (founder decision 2026-12-01).
 */
export async function InvoiceSheet(props: InvoiceProps) {
  const { locale, number, customer, lines, rows, total, paid, due } = props;
  const [t, seller, ...unstitched] = await Promise.all([
    getTranslations('ops.invoice'),
    getReturnAddress(),
    ...LOCALES.map((l) => getTranslations({ locale: l, namespace: 'commerce.unstitched' })),
  ]);
  const signed = (amount: number) => (amount < 0 ? `− ${formatPriceLKR(-amount)}` : formatPriceLKR(amount));

  return (
    <div className="flex flex-col gap-4">
      <div className="ops-print-hide ops-inline-form">
        <Link href={props.backHref as '/ops'} className="focus-ring field-message">
          ← {t('back')}
        </Link>
        <PrintButton label={t('print')} />
      </div>

      <article className="ops-invoice" aria-label={t('title')}>
        <header className="ops-invoice-head">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element -- a plain image prints reliably */}
            <img src="/brand/lunara-logo.webp" alt="Lunara Sarees" width={560} height={156} className="ops-print-logo ops-print-logo-l" />
            {seller.address && <p className="ops-slip-address ops-slip-muted">{seller.address}</p>}
            <p className="ops-slip-muted">
              {seller.phone ? `${seller.phone} · ` : ''}lunarasarees.com
            </p>
          </div>
          <div className="ops-invoice-meta">
            <p className="ops-invoice-title">{t('title')}</p>
            <p className="ops-slip-number">{number}</p>
            <p className="ops-slip-muted">{t('date', { date: formatDate(props.date, locale) })}</p>
          </div>
        </header>

        {props.cancelled && <p className="ops-slip-collect">{t('cancelled')}</p>}

        <section className="ops-slip-block" aria-labelledby="invoice-to">
          <h2 id="invoice-to" className="ops-slip-label">
            {t('billTo')}
          </h2>
          <p className="ops-slip-name">{customer.name}</p>
          <p>
            {customer.phone}
            {customer.email ? ` · ${customer.email}` : ''}
          </p>
          <p className="ops-slip-address">{customer.address}</p>
        </section>

        <table className="ops-invoice-table">
          <thead>
            <tr>
              <th scope="col">{t('item')}</th>
              <th scope="col">{t('quantity')}</th>
              <th scope="col">{t('unitPrice')}</th>
              <th scope="col">{t('amount')}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.key}>
                <td>
                  {line.title}
                  {line.detail && <span className="ops-slip-muted"> · {line.detail}</span>}
                </td>
                <td>{line.quantity}</td>
                <td>{formatPriceLKR(line.unitPrice)}</td>
                <td>{formatPriceLKR(line.unitPrice * line.quantity)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row" colSpan={3}>
                  {row.label}
                </th>
                <td>{signed(row.amount)}</td>
              </tr>
            ))}
            <tr className="ops-invoice-total">
              <th scope="row" colSpan={3}>
                {t('total')}
              </th>
              <td>{formatPriceLKR(total)}</td>
            </tr>
            <tr>
              <th scope="row" colSpan={3}>
                {t('paid')}
              </th>
              <td>{formatPriceLKR(paid)}</td>
            </tr>
            <tr className="ops-invoice-total">
              <th scope="row" colSpan={3}>
                {props.dueLabel}
              </th>
              <td>{formatPriceLKR(due)}</td>
            </tr>
          </tfoot>
        </table>

        <p>{t('payment', { method: props.payment })}</p>

        {props.schedule && props.schedule.length > 0 && (
          <section className="ops-slip-block" aria-labelledby="invoice-schedule">
            <h2 id="invoice-schedule" className="ops-slip-label">
              {t('schedule')}
            </h2>
            <ul className="ops-slip-items">
              {props.schedule.map((s) => (
                <li key={s.due.toISOString()}>
                  {formatDate(s.due, locale)} · {formatPriceLKR(s.amount)}
                </li>
              ))}
            </ul>
          </section>
        )}

        <ul className="ops-slip-unstitched" aria-label={t('unstitched')}>
          {unstitched.map((tl, i) => (
            <li key={LOCALES[i]} lang={LOCALES[i]}>
              {tl('message')}
            </li>
          ))}
        </ul>
        <p className="ops-slip-muted">{t('thanks')}</p>
      </article>
    </div>
  );
}
