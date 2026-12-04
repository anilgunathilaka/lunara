import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/primitives/Button';
import { updateOfficeCustomerAction } from '@/lib/ops/office-actions';
import { officeCustomerDetail, officeNames } from '@/lib/ops/office';
import { requireStaffPage } from '@/lib/ops/staff';
import { formatDate } from '@/lib/format/date';
import { formatPriceLKR } from '@/lib/pricing/format';
import { OpsFlash, SavingPopup, type OpsSearchParams } from '../../../shared';
import { SECTION_BASE, type SaleChannel } from '@/lib/office/channels';
import { DeleteCustomerButton } from '../DeleteCustomerButton';

/** One office customer: details and every sale with its balance (docs/4-architecture.md §3.13). */
export async function CustomerView({ params, searchParams, channel }: { params: Promise<{ locale: string; id: string }>; searchParams: OpsSearchParams; channel: SaleChannel }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const base = SECTION_BASE[channel];
  await requireStaffPage(locale, `/${locale}${base}/customers/${id}`);
  const [found, offices, query, t] = await Promise.all([officeCustomerDetail(id, channel), officeNames(), searchParams, getTranslations('ops.office')]);
  if (!found) notFound();
  const { customer, sales, totals, deletable } = found;
  const facebook = channel === 'facebook';

  return (
    <div className="flex flex-col gap-4">
      <Link href={`${base}/customers`} className="focus-ring field-message">
        ← {facebook ? t('facebookCustomers') : t('customers')}
      </Link>
      <h2 className="checkout-step-title">{customer.name}</h2>
      {!facebook && customer.office && <p className="ops-muted">{t('officeLine', { office: customer.office })}</p>}
      {facebook && (customer.facebookName || customer.facebookUrl) && (
        <p className="ops-muted">
          {t('facebookName')}: {customer.facebookName ?? '—'}
          {customer.facebookUrl && (
            <>
              {' · '}
              <a href={customer.facebookUrl} target="_blank" rel="noopener noreferrer" className="text-link">
                {t('facebookOpen')}
              </a>
            </>
          )}
        </p>
      )}
      <OpsFlash searchParams={query} popup />

      <dl className="ops-cost-summary">
        <div>
          <dt>{t('bought')}</dt>
          <dd>{formatPriceLKR(totals.bought)}</dd>
        </div>
        <div>
          <dt>{t('paid')}</dt>
          <dd>{formatPriceLKR(totals.paid)}</dd>
        </div>
        <div>
          <dt>{t('outstanding')}</dt>
          <dd>{formatPriceLKR(totals.outstanding)}</dd>
        </div>
      </dl>

      <section className="flex flex-col gap-2" aria-labelledby="sales">
        <h3 id="sales" className="checkout-step-title">
          {t('salesHeading')}
        </h3>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">{t('sale')}</th>
                <th scope="col">{t('total')}</th>
                <th scope="col">{t('paid')}</th>
                <th scope="col">{t('outstanding')}</th>
                <th scope="col">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {sales.map(({ sale, balance }) => (
                <tr key={sale.id}>
                  <td>
                    <Link href={`${base}/${sale.number}`} className="focus-ring">
                      <strong>{sale.number}</strong>
                    </Link>
                    <br />
                    <span className="ops-muted">
                      {formatDate(sale.soldOn, locale)}
                      {sale.status === 'cancelled' ? ` · ${t('cancelled')}` : ''}
                    </span>
                  </td>
                  <td>{formatPriceLKR(sale.total)}</td>
                  <td>{formatPriceLKR(balance.paid)}</td>
                  <td className={balance.overdue > 0 ? 'ops-status-out' : undefined}>{sale.status === 'cancelled' ? '—' : formatPriceLKR(Math.max(0, balance.outstanding))}</td>
                  <td>
                    {sale.status === 'active' ? (
                      <span className="ops-row-links">
                        <Link href={`${base}/${sale.number}#change-plan`} className="text-link focus-ring">
                          {t('changePlan')}
                        </Link>
                        {balance.outstanding > 0 && (
                          <Link href={`${base}/${sale.number}#record-payment`} className="text-link focus-ring">
                            {t('recordPayment')}
                          </Link>
                        )}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <form id="customer-details" action={updateOfficeCustomerAction} className="ops-form">
        <SavingPopup />
        <input type="hidden" name="locale" value={locale} />
        <input type="hidden" name="id" value={customer.id} />
        <input type="hidden" name="channel" value={channel} />
        <fieldset>
          <legend>{t('customerDetails')}</legend>
          <div className="ops-form-row">
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="name">
                {t('name')}
              </label>
              <input id="name" name="name" className="input" required minLength={2} maxLength={120} defaultValue={customer.name} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="phone">
                {t('phone')}
              </label>
              <input id="phone" name="phone" type="tel" inputMode="tel" className="input" required maxLength={20} defaultValue={customer.phone} />
            </div>
          </div>
          {facebook && <input type="hidden" name="office" value={customer.office ?? ''} />}
          {!facebook && (
            <>
              <input type="hidden" name="facebookName" value={customer.facebookName ?? ''} />
              <input type="hidden" name="facebookUrl" value={customer.facebookUrl ?? ''} />
            </>
          )}
          <div className="ops-form-row">
            {!facebook && (
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="office">
                {t('office')}
              </label>
              <input id="office" name="office" className="input" maxLength={120} autoComplete="off" list="office-names" placeholder={t('officeHint')} defaultValue={customer.office ?? ''} />
              <datalist id="office-names">
                {offices.map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
            </div>
            )}
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="address">
                {t('address')}
              </label>
              <input id="address" name="address" className="input" maxLength={500} defaultValue={customer.address ?? ''} />
            </div>
          </div>
          {/* The customer on Facebook (founder decision 2026-11-30). */}
          {facebook && (
          <div className="ops-form-row">
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="facebookName">
                {t('facebookName')}
              </label>
              <input id="facebookName" name="facebookName" className="input" maxLength={120} autoComplete="off" defaultValue={customer.facebookName ?? ''} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="facebookUrl">
                {t('facebookUrl')}
              </label>
              <input
                id="facebookUrl"
                name="facebookUrl"
                type="url"
                inputMode="url"
                className="input"
                maxLength={300}
                placeholder="https://facebook.com/…"
                defaultValue={customer.facebookUrl ?? ''}
              />
            </div>
          </div>
          )}
          <label className="field-label" htmlFor="note">
            {t('customerNoteField')}
          </label>
          <input id="note" name="note" className="input" maxLength={300} defaultValue={customer.note ?? ''} />
        </fieldset>
        <div>
          <Button type="submit" variant="secondary">
            {t('saveCustomer')}
          </Button>
        </div>
      </form>

      {deletable && (
        <section className="ops-form" aria-labelledby="delete-customer">
          <fieldset>
            <legend id="delete-customer">{t('deleteHeading')}</legend>
            <p className="field-message">{t('deleteNote')}</p>
            <div>
              <DeleteCustomerButton id={customer.id} locale={locale} channel={channel} label={t('deleteCustomer')} confirmText={t('deleteConfirm', { name: customer.name })} size="md" />
            </div>
          </fieldset>
        </section>
      )}
    </div>
  );
}
