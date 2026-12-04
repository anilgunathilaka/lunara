import { notFound, redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/primitives/Button';
import { MAX_INSTALMENTS, dayOf } from '@/lib/office/plan';
import { cancelOfficeSaleAction, recordPaymentAction, updateDeliveryAction, updatePlanAction, voidPaymentAction } from '@/lib/ops/office-actions';
import { PAYMENT_METHODS, SECTION_BASE, type SaleChannel } from '@/lib/office/channels';
import { officeSaleDetail } from '@/lib/ops/office';
import { requireStaffPage } from '@/lib/ops/staff';
import { formatDate, formatDateTime } from '@/lib/format/date';
import { formatPriceLKR } from '@/lib/pricing/format';
import { OpsFlash, SavingPopup, type OpsSearchParams } from '../../shared';
import { stateClass } from '../shared';
import { InstalmentRows } from '../new/InstalmentRows';
import { PlanTotals } from '../new/PlanTotals';

/** One office sale: what was sold, the plan, every payment, and what is still owed (docs/4-architecture.md §3.13). */
export async function SaleView({ params, searchParams, channel }: { params: Promise<{ locale: string; number: string }>; searchParams: OpsSearchParams; channel: SaleChannel }) {
  const { locale, number } = await params;
  setRequestLocale(locale);
  const base = SECTION_BASE[channel];
  await requireStaffPage(locale, `/${locale}${base}/${number}`);
  const [found, query, t, tInvoice] = await Promise.all([officeSaleDetail(number), searchParams, getTranslations('ops.office'), getTranslations('ops.invoice')]);
  if (!found) notFound();
  const { sale, balance, today } = found;
  // A sale opens in its own section only.
  if (sale.channel !== channel) redirect(`/${locale}${SECTION_BASE[sale.channel]}/${sale.number}`);
  const facebook = channel === 'facebook';
  const active = sale.status === 'active';
  const hidden = (
    <>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="number" value={sale.number} />
      <input type="hidden" name="channel" value={channel} />
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <Link href={`${base}`} className="focus-ring field-message">
        ← {facebook ? t('backFacebook') : t('back')}
      </Link>
      <h2 className="checkout-step-title">
        {sale.number} · {active ? (balance.outstanding <= 0 ? t('fullyPaid') : t('open')) : t('cancelled')}
      </h2>
      <p className="field-message ops-muted">
        {formatDate(sale.soldOn, locale)} ·{' '}
        {t('soldBy', { who: sale.soldBy })}
      </p>
      <OpsFlash searchParams={query} popup />

      <dl className="ops-cost-summary">
        <div>
          <dt>{t('total')}</dt>
          <dd>{formatPriceLKR(sale.total)}</dd>
        </div>
        <div>
          <dt>{t('paid')}</dt>
          <dd>{formatPriceLKR(balance.paid)}</dd>
        </div>
        <div>
          <dt>{t('outstanding')}</dt>
          <dd className={balance.overdue > 0 ? 'ops-status-out' : undefined}>{formatPriceLKR(Math.max(0, balance.outstanding))}</dd>
        </div>
        {balance.overdue > 0 && (
          <div>
            <dt>{t('overdueTotal')}</dt>
            <dd className="ops-status-out">{formatPriceLKR(balance.overdue)}</dd>
          </div>
        )}
      </dl>
      {!active && (
        <p className="field-message ops-status-out" role="status">
          {t('cancelledOn', { when: sale.cancelledAt ? formatDateTime(sale.cancelledAt, locale) : '', who: sale.cancelledBy ?? '', reason: sale.cancelReason ?? '' })}
          {balance.paid > 0 ? ` ${t('refundDue', { amount: formatPriceLKR(balance.paid) })}` : ''}
        </p>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="customer">
        <h3 id="customer" className="checkout-step-title">
          {t('customer')}
        </h3>
        <p className="field-message">
          <Link href={`${base}/customers/${sale.customer.id}`} className="focus-ring">
            <strong>{sale.customer.name}</strong>
          </Link>{' '}
          · <a href={`tel:${sale.customer.phone}`}>{sale.customer.phone}</a>
          {sale.customer.address ? ` · ${sale.customer.address}` : ''}
        </p>
        {(sale.customer.facebookName || sale.customer.facebookUrl) && (
          <p className="field-message">
            {t('facebookName')}: {sale.customer.facebookName ?? '—'}
            {sale.customer.facebookUrl && (
              <>
                {' · '}
                <a href={sale.customer.facebookUrl} target="_blank" rel="noopener noreferrer" className="text-link">
                  {t('facebookOpen')}
                </a>
              </>
            )}
          </p>
        )}
      </section>

      {/* Facebook sales are posted (founder decision 2026-11-30): where to, by whom, and the tracking number. */}
      {sale.channel === 'facebook' && (
        <section className="flex flex-col gap-2" aria-labelledby="delivery">
          <h3 id="delivery" className="checkout-step-title">
            {t('deliveryLegend')}
          </h3>
          <dl className="ops-cost-summary">
            <div>
              <dt>{t('deliveryAddress')}</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{sale.deliveryAddress ?? '—'}</dd>
            </div>
            <div>
              <dt>{t('courier')}</dt>
              <dd>{sale.courier ?? '—'}</dd>
            </div>
            <div>
              <dt>{t('trackingNumber')}</dt>
              <dd>{sale.trackingNumber ?? t('notPostedYet')}</dd>
            </div>
            <div>
              <dt>{t('deliveryCharge')}</dt>
              <dd>{formatPriceLKR(sale.deliveryCharge)}</dd>
            </div>
          </dl>
          {/* A slip to print and put on the parcel (founder decision 2026-11-30). */}
          <div className="ops-inline-form">
            <Link href={`/ops/facebook/${sale.number}/slip`} className="btn focus-ring btn-secondary btn-sm">
              {t('slipPrint')}
            </Link>
            <Link href={`/ops/facebook/${sale.number}/invoice`} className="btn focus-ring btn-secondary btn-sm">
              {tInvoice('open')}
            </Link>
          </div>
          {active && (
            <details>
              <summary className="text-link">{t('editDelivery')}</summary>
              <form action={updateDeliveryAction} className="ops-form">
                <SavingPopup />
                {hidden}
                <label className="field-label" htmlFor="deliveryAddress">
                  {t('deliveryAddress')}
                </label>
                <textarea id="deliveryAddress" name="deliveryAddress" className="input" rows={3} required minLength={5} maxLength={500} defaultValue={sale.deliveryAddress ?? ''} />
                <div className="ops-form-row">
                  <div className="flex flex-col gap-1">
                    <label className="field-label" htmlFor="courier">
                      {t('courier')}
                    </label>
                    <input id="courier" name="courier" className="input" maxLength={80} defaultValue={sale.courier ?? ''} placeholder={t('courierHint')} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="field-label" htmlFor="trackingNumber">
                      {t('trackingNumber')}
                    </label>
                    <input id="trackingNumber" name="trackingNumber" className="input" maxLength={80} defaultValue={sale.trackingNumber ?? ''} />
                  </div>
                </div>
                <div>
                  <Button type="submit" variant="secondary">
                    {t('saveDelivery')}
                  </Button>
                </div>
              </form>
            </details>
          )}
        </section>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="items">
        <h3 id="items" className="checkout-step-title">
          {t('items')}
        </h3>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">{t('item')}</th>
                <th scope="col">{t('quantity')}</th>
                <th scope="col">{t('unitPrice')}</th>
                <th scope="col">{t('lineTotal')}</th>
              </tr>
            </thead>
            <tbody>
              {sale.lines.map((line) => (
                <tr key={line.id}>
                  <td>
                    {line.title}
                    <br />
                    <span className="ops-muted">{[line.sareeSku, line.jacketSku].filter(Boolean).join(' + ')}</span>
                  </td>
                  <td>{line.quantity}</td>
                  <td>{formatPriceLKR(line.unitPrice)}</td>
                  <td>{formatPriceLKR(line.unitPrice * line.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Every price change is attributed inline, beside the price (CLAUDE.md). */}
        <dl className="ops-cost-summary">
          <div>
            <dt>{t('shopPrice')}</dt>
            <dd>{formatPriceLKR(sale.subtotal)}</dd>
          </div>
          {sale.discount > 0 && (
            <div>
              <dt>{t('discount')}</dt>
              <dd>
                − {formatPriceLKR(sale.discount)} · {sale.discountReason}
              </dd>
            </div>
          )}
          {sale.deliveryCharge > 0 && (
            <div>
              <dt>{t('deliveryCharge')}</dt>
              <dd>+ {formatPriceLKR(sale.deliveryCharge)}</dd>
            </div>
          )}
          <div>
            <dt>{t('total')}</dt>
            <dd>{formatPriceLKR(sale.total)}</dd>
          </div>
        </dl>
        {sale.note && <p className="field-message ops-muted">{sale.note}</p>}
      </section>

      <section className="flex flex-col gap-2" aria-labelledby="plan">
        <h3 id="plan" className="checkout-step-title">
          {t('planLegend')}
        </h3>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t('due')}</th>
                <th scope="col">{t('amount')}</th>
                <th scope="col">{t('stillOwed')}</th>
                <th scope="col">{t('status')}</th>
              </tr>
            </thead>
            <tbody>
              {balance.instalments.map((i) => (
                <tr key={i.seq}>
                  <td>{i.seq}</td>
                  <td>{formatDate(i.dueDate, locale)}</td>
                  <td>{formatPriceLKR(i.amount)}</td>
                  <td>{formatPriceLKR(i.remaining)}</td>
                  <td className={stateClass(i.state)}>{t(`state.${i.state}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {active && balance.outstanding > 0 && (
        <form id="record-payment" action={recordPaymentAction} className="ops-form ops-anchor">
          <SavingPopup />
          {hidden}
          <fieldset>
            <legend>{t('recordPayment')}</legend>
            <div className="ops-form-row">
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="amount">
                  {t('amount')}
                </label>
                <input id="amount" name="amount" type="number" min={1} max={balance.outstanding} step={1} required className="input ops-number-input" defaultValue={balance.next?.remaining ?? balance.outstanding} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="paidOn">
                  {t('paidOn')}
                </label>
                <input id="paidOn" name="paidOn" type="date" required className="input" defaultValue={today} max={today} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="method">
                  {t('method')}
                </label>
                <select id="method" name="method" className="input" defaultValue="cash">
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {t(`methods.${m}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="ops-form-row">
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="reference">
                  {t('reference')}
                </label>
                <input id="reference" name="reference" className="input" maxLength={100} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="paymentNote">
                  {t('paymentNote')}
                </label>
                <input id="paymentNote" name="note" className="input" maxLength={300} />
              </div>
            </div>
            <p className="field-message">{t('outstandingNow', { amount: formatPriceLKR(balance.outstanding) })}</p>
          </fieldset>
          <div>
            <Button type="submit">{t('savePayment')}</Button>
          </div>
        </form>
      )}

      <section className="flex flex-col gap-2" aria-labelledby="payments">
        <h3 id="payments" className="checkout-step-title">
          {t('payments')}
        </h3>
        {sale.payments.length === 0 ? (
          <p className="field-message">{t('noPayments')}</p>
        ) : (
          <div className="ops-table-wrap">
            <table className="ops-table">
              <thead>
                <tr>
                  <th scope="col">{t('paidOn')}</th>
                  <th scope="col">{t('amount')}</th>
                  <th scope="col">{t('method')}</th>
                  <th scope="col">{t('receivedBy')}</th>
                  <th scope="col">
                    <span className="sr-only">{t('void')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sale.payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.paidOn, locale)}</td>
                    <td className={p.voidedAt ? 'ops-muted' : undefined}>
                      {p.voidedAt ? <s>{formatPriceLKR(p.amount)}</s> : formatPriceLKR(p.amount)}
                      {p.voidedAt && (
                        <>
                          <br />
                          {t('voided', { who: p.voidedBy ?? '', reason: p.voidReason ?? '' })}
                        </>
                      )}
                    </td>
                    <td>
                      {t(`methods.${p.method}`)}
                      {p.reference ? ` · ${p.reference}` : ''}
                      {p.note && (
                        <>
                          <br />
                          <span className="ops-muted">{p.note}</span>
                        </>
                      )}
                    </td>
                    <td>{p.receivedBy}</td>
                    <td>
                      {!p.voidedAt && (
                        <form action={voidPaymentAction} className="ops-inline-form">
                          <SavingPopup />
                          {hidden}
                          <input type="hidden" name="paymentId" value={p.id} />
                          <input name="reason" className="input" required minLength={2} maxLength={300} aria-label={t('voidReason')} placeholder={t('voidReason')} />
                          <Button type="submit" size="sm" variant="tertiary">
                            {t('void')}
                          </Button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {active && (
        <form id="change-plan" action={updatePlanAction} className="ops-form ops-anchor">
          <SavingPopup />
          {hidden}
          <fieldset>
            <legend>{t('changePlan')}</legend>
            <p className="field-message">{t('changePlanNote', { total: formatPriceLKR(sale.total) })}</p>
            <InstalmentRows
              max={MAX_INSTALMENTS}
              initial={2}
              today={dayOf(sale.soldOn)}
              start={sale.instalments.map((inst) => ({ due: dayOf(inst.dueDate), amount: inst.amount }))}
              labels={{
                due: t.raw('dueN') as string,
                amount: t.raw('amountN') as string,
                auto: t('auto'),
                add: t('addInstalment'),
                remove: t.raw('removeInstalment') as string,
              }}
            />
            <PlanTotals
              fixed={{ total: sale.total, paid: balance.paid }}
              labels={{
                paidSoFar: t.raw('planPaidSoFar') as string,
                chooseItems: t('planChooseItems'),
                total: t.raw('planTotal') as string,
                totalDetail: t.raw('planTotalDetail') as string,
                even: t.raw('planEven') as string,
                rest: t.raw('planRest') as string,
                entered: t.raw('planEntered') as string,
                short: t.raw('planShort') as string,
                over: t.raw('planOver') as string,
                match: t('planMatch'),
                partial: t('planPartial'),
              }}
            />
          </fieldset>
          <div>
            <Button type="submit" variant="secondary">
              {t('savePlan')}
            </Button>
          </div>
        </form>
      )}

      {active && (
        <form action={cancelOfficeSaleAction} className="ops-form">
          <SavingPopup />
          {hidden}
          <fieldset className="ops-danger-zone">
            <legend>{t('cancelSale')}</legend>
            <p className="field-message">{t('cancelNote')}</p>
            <label className="field-label" htmlFor="cancelReason">
              {t('cancelReason')}
            </label>
            <input id="cancelReason" name="reason" className="input" required minLength={2} maxLength={300} />
            <label className="ops-inline-form field-message">
              <input type="checkbox" name="confirm" required />
              {t('cancelConfirm')}
            </label>
          </fieldset>
          <div>
            <Button type="submit" variant="tertiary">
              {t('cancelSale')}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
