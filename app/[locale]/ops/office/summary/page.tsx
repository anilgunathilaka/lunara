import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { officeSummary } from '@/lib/ops/office';
import { requireStaffPage } from '@/lib/ops/staff';
import { formatPriceLKR } from '@/lib/pricing/format';
import { isPaymentMethod } from '@/lib/office/channels';

/**
 * Office sales totals (founder decision 2026-11-29): what has been sold in
 * the office, what has come in and what is still owed, then the same by
 * saree, by office, by payment method and by month due. Reached from the
 * Overview's "Office balance due" card and the Office sales page.
 */
export default async function OpsOfficeSummaryPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/office/summary`);
  const [data, t, tOffice] = await Promise.all([officeSummary(), getTranslations('ops.officeSummary'), getTranslations('ops.office')]);
  const { totals } = data;
  const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
  const month = (ym: string) => new Intl.DateTimeFormat(locale === 'si' ? 'si-LK' : locale === 'ta' ? 'ta-LK' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${ym}-01T00:00:00Z`));
  const methodLabel = (m: string) => (isPaymentMethod(m) ? tOffice(`methods.${m}`) : m);

  return (
    <div className="flex flex-col gap-5">
      <Link href="/ops/office" className="focus-ring field-message">
        ← {t('back')}
      </Link>
      <p className="field-message" style={{ maxWidth: '68ch' }}>
        {t('intro')}
      </p>

      <ul className="ops-kpis" aria-label={t('totalsLabel')}>
        <li className="ops-card ops-kpi ops-kpi-accent">
          <p className="ops-kpi-label">{t('sold')}</p>
          <p className="ops-kpi-value">{formatPriceLKR(totals.sold)}</p>
          <p className="ops-kpi-meta ops-kpi-meta-light">{t('soldMeta', { sales: totals.sales, pieces: totals.pieces, customers: totals.customers })}</p>
        </li>
        <li className="ops-card ops-kpi">
          <p className="ops-kpi-label">{t('received')}</p>
          <p className="ops-kpi-value">{formatPriceLKR(totals.received)}</p>
          <p className="ops-kpi-meta">{t('receivedMeta', { percent: percent(totals.received, totals.sold), paid: totals.paidSales })}</p>
        </li>
        <li className="ops-card ops-kpi">
          <p className="ops-kpi-label">{t('owed')}</p>
          <p className="ops-kpi-value">{formatPriceLKR(totals.outstanding)}</p>
          <p className="ops-kpi-meta">{tOffice('salesCount', { count: totals.openSales })}</p>
        </li>
        <li className="ops-card ops-kpi">
          <p className="ops-kpi-label">{t('overdue')}</p>
          <p className={`ops-kpi-value${totals.overdue > 0 ? ' ops-status-out' : ''}`}>{formatPriceLKR(totals.overdue)}</p>
          <p className="ops-kpi-meta">{tOffice('salesCount', { count: totals.overdueSales })}</p>
        </li>
        <li className="ops-card ops-kpi">
          <p className="ops-kpi-label">{t('dueWeek')}</p>
          <p className="ops-kpi-value">{formatPriceLKR(totals.dueThisWeek)}</p>
          <p className="ops-kpi-meta">{t('dueWeekMeta')}</p>
        </li>
      </ul>
      <p className="field-message">{t('check', { sold: formatPriceLKR(totals.sold), received: formatPriceLKR(totals.received), owed: formatPriceLKR(totals.outstanding) })}</p>

      <div className="ops-grid">
        <section className="ops-card ops-grid-full" aria-labelledby="by-channel">
          <div className="ops-card-head">
            <h2 id="by-channel" className="ops-card-title">
              {t('byChannel')}
            </h2>
          </div>
          <div className="ops-table-wrap">
            <table className="ops-table">
              <thead>
                <tr>
                  <th scope="col">{t('channel')}</th>
                  <th scope="col">{t('sales')}</th>
                  <th scope="col">{t('pieces')}</th>
                  <th scope="col">{t('sold')}</th>
                  <th scope="col">{t('received')}</th>
                  <th scope="col">{t('owed')}</th>
                </tr>
              </thead>
              <tbody>
                {data.byChannel.map((row) => (
                  <tr key={row.channel}>
                    <td>
                      <Link href={`/ops/office?show=all&via=${row.channel}` as '/ops/office'} className="focus-ring">
                        {tOffice(`channels.${row.channel}`)}
                      </Link>
                    </td>
                    <td>{row.sales}</td>
                    <td>{row.pieces}</td>
                    <td>{formatPriceLKR(row.sold)}</td>
                    <td>{formatPriceLKR(row.received)}</td>
                    <td>{formatPriceLKR(row.owed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="ops-card ops-grid-full" aria-labelledby="by-saree">
          <div className="ops-card-head">
            <h2 id="by-saree" className="ops-card-title">
              {t('bySaree')}
            </h2>
            <p className="ops-card-sub">{t('bySareeNote')}</p>
          </div>
          {data.bySaree.length === 0 ? (
            <p className="ops-empty">{t('none')}</p>
          ) : (
            <div className="ops-table-wrap">
              <table className="ops-table">
                <thead>
                  <tr>
                    <th scope="col">{t('saree')}</th>
                    <th scope="col">{t('pieces')}</th>
                    <th scope="col">{t('sold')}</th>
                    <th scope="col">{t('received')}</th>
                    <th scope="col">{t('owed')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.bySaree.map((row) => (
                    <tr key={row.name}>
                      <td>{row.name}</td>
                      <td>{row.pieces}</td>
                      <td>{formatPriceLKR(row.sold)}</td>
                      <td>{formatPriceLKR(row.received)}</td>
                      <td>{formatPriceLKR(row.owed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ops-card ops-grid-full" aria-labelledby="by-office">
          <div className="ops-card-head">
            <h2 id="by-office" className="ops-card-title">
              {t('byOffice')}
            </h2>
          </div>
          {data.byOffice.length === 0 ? (
            <p className="ops-empty">{t('none')}</p>
          ) : (
            <div className="ops-table-wrap">
              <table className="ops-table">
                <thead>
                  <tr>
                    <th scope="col">{t('office')}</th>
                    <th scope="col">{t('customers')}</th>
                    <th scope="col">{t('sales')}</th>
                    <th scope="col">{t('sold')}</th>
                    <th scope="col">{t('received')}</th>
                    <th scope="col">{t('owed')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.byOffice.map((row) => (
                    <tr key={row.name}>
                      <td>
                        <Link href={{ pathname: '/ops/office/customers', query: { office: row.name } }} className="focus-ring">
                          {row.name}
                        </Link>
                      </td>
                      <td>{row.customers}</td>
                      <td>{row.sales}</td>
                      <td>{formatPriceLKR(row.sold)}</td>
                      <td>{formatPriceLKR(row.received)}</td>
                      <td>{formatPriceLKR(row.owed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ops-card" aria-labelledby="by-method">
          <div className="ops-card-head">
            <h2 id="by-method" className="ops-card-title">
              {t('byMethod')}
            </h2>
          </div>
          {data.byMethod.length === 0 ? (
            <p className="ops-empty">{t('noPayments')}</p>
          ) : (
            <dl className="ops-summary-list">
              {data.byMethod.map((row) => (
                <div key={row.method}>
                  <dt>
                    {methodLabel(row.method)} <span className="ops-muted">· {t('payments', { count: row.count })}</span>
                  </dt>
                  <dd>{formatPriceLKR(row.amount)}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <section className="ops-card" aria-labelledby="by-month">
          <div className="ops-card-head">
            <h2 id="by-month" className="ops-card-title">
              {t('byMonth')}
            </h2>
            <p className="ops-card-sub">{t('byMonthNote')}</p>
          </div>
          {data.byMonth.length === 0 ? (
            <p className="ops-empty">{t('nothingDue')}</p>
          ) : (
            <dl className="ops-summary-list">
              {data.byMonth.map((row) => (
                <div key={row.month}>
                  <dt>{month(row.month)}</dt>
                  <dd>{formatPriceLKR(row.amount)}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}
