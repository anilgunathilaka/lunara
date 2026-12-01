import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { formatDate } from '@/lib/format/date';
import { FINANCE_CHANNELS, financeSnapshot, marginPercent, type FinanceTotals } from '@/lib/ops/finance';
import { requireStaffPage } from '@/lib/ops/staff';
import { formatPriceLKR } from '@/lib/pricing/format';
import type { OpsSearchParams } from '../shared';

const PERIODS = ['30', '90', '365', 'all'] as const;
type Period = (typeof PERIODS)[number];

/**
 * Sales & profit (founder decision 2026-12-01): the full sales, paid, due,
 * cost and profit, in all and for online, office and Facebook sales. How
 * each figure is counted is in lib/ops/finance.ts and said on the page.
 */
export default async function OpsFinancePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/finance`);
  const query = await searchParams;
  const period: Period = PERIODS.includes(query.period as Period) ? (query.period as Period) : 'all';
  const [data, t, tPeriod] = await Promise.all([financeSnapshot(period === 'all' ? null : Number(period)), getTranslations('ops.finance'), getTranslations('ops.insights.period')]);
  const { all, since } = data;

  const signed = (amount: number) => (amount < 0 ? `− ${formatPriceLKR(-amount)}` : formatPriceLKR(amount));
  const margin = (totals: FinanceTotals) => {
    const percent = marginPercent(totals);
    if (totals.count === 0) return '—';
    return percent === null ? t('noMargin') : t('margin', { percent });
  };

  return (
    <div className="flex flex-col gap-6">
      <nav className="ops-nav" aria-label={t('periodLabel')}>
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={{ pathname: '/ops/finance', query: { period: p } }}
            className="ops-nav-link focus-ring"
            aria-current={p === period ? 'page' : undefined}
          >
            {tPeriod(p)}
          </Link>
        ))}
      </nav>
      {since && <p className="field-message">{t('since', { date: formatDate(since, locale) })}</p>}

      <ul className="ops-kpis">
        <li className="ops-card ops-kpi">
          <p className="ops-kpi-label">{t('sales')}</p>
          <p className="ops-kpi-value">{formatPriceLKR(all.sales)}</p>
          <p className="ops-kpi-meta">{t('salesCount', { count: all.count })}</p>
        </li>
        <li className="ops-card ops-kpi">
          <p className="ops-kpi-label">{t('paid')}</p>
          <p className="ops-kpi-value">{formatPriceLKR(all.paid)}</p>
        </li>
        <li className="ops-card ops-kpi">
          <p className="ops-kpi-label">{t('due')}</p>
          <p className="ops-kpi-value">{formatPriceLKR(all.due)}</p>
        </li>
        <li className="ops-card ops-kpi">
          <p className="ops-kpi-label">{t('cost')}</p>
          <p className="ops-kpi-value">{formatPriceLKR(all.cost)}</p>
        </li>
        <li className="ops-card ops-kpi ops-kpi-accent">
          <p className="ops-kpi-label">{t('profit')}</p>
          <p className="ops-kpi-value">{signed(all.profit)}</p>
          <p className="ops-kpi-meta">{margin(all)}</p>
        </li>
      </ul>

      {all.missingCost > 0 && (
        <p className="field-message ops-warning-text" role="note">
          {t('missingCost', { count: all.missingCost })}{' '}
          <Link href="/ops/costs" className="focus-ring">
            {t('enterCosts')}
          </Link>
        </p>
      )}

      <section className="ops-card" aria-labelledby="finance-by-channel">
        <div className="ops-card-head">
          <h2 id="finance-by-channel" className="ops-card-title">
            {t('byChannel')}
          </h2>
        </div>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">{t('channel')}</th>
                <th scope="col" className="ops-num">
                  {t('count')}
                </th>
                <th scope="col" className="ops-num">
                  {t('sales')}
                </th>
                <th scope="col" className="ops-num">
                  {t('paid')}
                </th>
                <th scope="col" className="ops-num">
                  {t('due')}
                </th>
                <th scope="col" className="ops-num">
                  {t('cost')}
                </th>
                <th scope="col" className="ops-num">
                  {t('profit')}
                </th>
              </tr>
            </thead>
            <tbody>
              {[...FINANCE_CHANNELS.map((c) => [c, data.byChannel[c]] as const), ['all', all] as const].map(([key, row]) => (
                <tr key={key}>
                  <th scope="row" className={key === 'all' ? 'ops-strong' : undefined}>
                    {t(`channels.${key}`)}
                  </th>
                  <td className="ops-num">{row.count}</td>
                  <td className="ops-num">{formatPriceLKR(row.sales)}</td>
                  <td className="ops-num">{formatPriceLKR(row.paid)}</td>
                  <td className="ops-num">{formatPriceLKR(row.due)}</td>
                  <td className="ops-num">{formatPriceLKR(row.cost)}</td>
                  <td className={key === 'all' ? 'ops-num ops-strong' : 'ops-num'}>
                    {signed(row.profit)}
                    <br />
                    <span className="field-message">{margin(row)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="finance-how">
        <h2 id="finance-how" className="field-label">
          {t('howHeading')}
        </h2>
        <ul className="field-message" style={{ maxWidth: '72ch' }}>
          <li>{t('howSales')}</li>
          <li>{t('howPaid')}</li>
          <li>{t('howProfit')}</li>
        </ul>
      </section>
    </div>
  );
}
