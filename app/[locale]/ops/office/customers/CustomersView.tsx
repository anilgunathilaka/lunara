import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/primitives/Button';
import { officeCustomerList, officeNames } from '@/lib/ops/office';
import { requireStaffPage } from '@/lib/ops/staff';
import { formatPriceLKR } from '@/lib/pricing/format';
import { OpsFlash, type OpsSearchParams } from '../../shared';
import { SECTION_BASE, type SaleChannel } from '@/lib/office/channels';
import { DeleteCustomerButton } from './DeleteCustomerButton';

/**
 * Everyone who has bought in the office, with what they still owe
 * (docs/4-architecture.md §3.13), filterable by the office they work at.
 */
export async function CustomersView({ params, searchParams, channel }: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams; channel: SaleChannel }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const base = SECTION_BASE[channel];
  await requireStaffPage(locale, `/${locale}${base}/customers`);
  const query = await searchParams;
  const facebook = channel === 'facebook';
  const offices = facebook ? [] : await officeNames();
  // Only an office that exists is a filter; anything else shows everyone.
  const office = offices.find((o) => o.toLowerCase() === String(query.office ?? '').trim().toLowerCase());
  const [customers, t] = await Promise.all([officeCustomerList(channel, office), getTranslations('ops.office')]);

  return (
    <div className="flex flex-col gap-4">
      <Link href={`${base}`} className="focus-ring field-message">
        ← {facebook ? t('backFacebook') : t('back')}
      </Link>
      <h2 className="checkout-step-title">{t('customers')}</h2>
      <OpsFlash searchParams={query} popup />
      {offices.length > 0 && (
        <form method="get" className="ops-inline-form" role="search" aria-label={t('officeFilter')}>
          <label className="field-label" htmlFor="office-filter">
            {t('office')}
          </label>
          <select id="office-filter" name="office" className="input" defaultValue={office ?? ''}>
            <option value="">{t('allOffices')}</option>
            {offices.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
          <Button type="submit" variant="secondary" size="sm">
            {t('applyFilter')}
          </Button>
        </form>
      )}
      {customers.length === 0 ? (
        <p className="field-message">{office ? t('noCustomersAtOffice', { office }) : facebook ? t('noFacebookCustomers') : t('noCustomers')}</p>
      ) : (
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">{t('name')}</th>
                <th scope="col">{t('phone')}</th>
                <th scope="col">{facebook ? t('facebookName') : t('office')}</th>
                <th scope="col">{t('salesHeading')}</th>
                <th scope="col">{t('bought')}</th>
                <th scope="col">{t('outstanding')}</th>
                <th scope="col">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`${base}/customers/${c.id}`} className="focus-ring">
                      <strong>{c.name}</strong>
                    </Link>
                  </td>
                  <td>{c.phone}</td>
                  <td>{(facebook ? c.facebookName : c.office) ?? '—'}</td>
                  <td>{c.sales}</td>
                  <td>{formatPriceLKR(c.bought)}</td>
                  <td className={c.overdue > 0 ? 'ops-status-out' : undefined}>
                    {formatPriceLKR(c.outstanding)}
                    {c.overdue > 0 ? ` · ${t('overdueAmount', { amount: formatPriceLKR(c.overdue) })}` : ''}
                  </td>
                  <td>
                    <div className="ops-inline-form">
                      <Link
                        href={`${base}/customers/${c.id}#customer-details`}
                        className="btn focus-ring btn-secondary btn-sm"
                        aria-label={t('editCustomer', { name: c.name })}
                      >
                        {t('edit')}
                      </Link>
                      {c.deletable ? (
                        <DeleteCustomerButton
                          id={c.id}
                          locale={locale}
                          channel={channel}
                          label={t('deleteCustomer')}
                          ariaLabel={t('deleteLabel', { name: c.name })}
                          confirmText={t('deleteConfirm', { name: c.name })}
                        />
                      ) : (
                        <span className="ops-muted" title={t('cannotDeleteNote')}>
                          {t('cannotDelete')}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
