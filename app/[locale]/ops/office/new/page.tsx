import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/primitives/Button';
import { MAX_INSTALMENTS, OFFICE_ITEM_ROWS, todayInSriLanka } from '@/lib/office/plan';
import { createOfficeSaleAction } from '@/lib/ops/office-actions';
import { officeItemOptions, officeNames } from '@/lib/ops/office';
import { requireStaffPage } from '@/lib/ops/staff';
import { formatPriceLKR } from '@/lib/pricing/format';
import { OpsFlash, type OpsSearchParams } from '../../shared';
import { ItemRows, type ItemOption } from './ItemRows';
import { InstalmentRows } from './InstalmentRows';
import { PlanTotals } from './PlanTotals';
import { ShowWhen } from '../../ShowWhen';
import { PAYMENT_METHODS } from '@/lib/office/channels';

/**
 * Record a sale made in the office (docs/4-architecture.md §3.13). Items
 * are chosen from the live catalogue at shop prices; the server prices the
 * sale, takes the stock and saves the instalment plan. Facebook sales use
 * the same form (founder decision 2026-11-30): "Sold via" Facebook asks for
 * the customer's Facebook name and the delivery details instead of an office.
 */
export default async function OpsNewOfficeSalePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/office/new`);
  const [options, offices, query, t] = await Promise.all([officeItemOptions(), officeNames(), searchParams, getTranslations('ops.office')]);
  const today = todayInSriLanka();
  const via = query.via === 'facebook' ? 'facebook' : 'office';
  const option = (o: { value: string; name: string; price: number; available: number }): ItemOption => ({
    value: o.value,
    label: `${o.name} · ${formatPriceLKR(o.price)} · ${t('inStock', { count: o.available })}`,
    disabled: o.available <= 0,
  });
  // For the running total only; the server prices the sale itself.
  const prices = Object.fromEntries([...options.sarees, ...options.jackets].map((o) => [o.value, o.price]));

  return (
    <div className="flex flex-col gap-4">
      <Link href="/ops/office" className="focus-ring field-message">
        ← {t('back')}
      </Link>
      <h2 className="checkout-step-title">{t('newSale')}</h2>
      <OpsFlash searchParams={query} />

      <form action={createOfficeSaleAction} className="ops-form">
        <input type="hidden" name="locale" value={locale} />

        <fieldset>
          <legend>{t('channelLegend')}</legend>
          <label className="field-label" htmlFor="channel">
            {t('channel')}
          </label>
          <select id="channel" name="channel" className="input" defaultValue={via}>
            <option value="office">{t('channels.office')}</option>
            <option value="facebook">{t('channels.facebook')}</option>
          </select>
        </fieldset>

        <fieldset>
          <legend>{t('customer')}</legend>
          <p className="field-message">{t('customerNote')}</p>
          <div className="ops-form-row">
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="customerName">
                {t('name')}
              </label>
              <input id="customerName" name="customerName" className="input" required minLength={2} maxLength={120} autoComplete="off" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="phone">
                {t('phone')}
              </label>
              <input id="phone" name="phone" type="tel" inputMode="tel" className="input" required maxLength={20} placeholder="07X XXX XXXX" autoComplete="off" />
            </div>
          </div>
          <ShowWhen field="channel" value="facebook">
            <div className="ops-form-row">
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="facebookName">
                  {t('facebookName')}
                </label>
                <input id="facebookName" name="facebookName" className="input" maxLength={120} autoComplete="off" />
              </div>
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="facebookUrl">
                  {t('facebookUrl')}
                </label>
                <input id="facebookUrl" name="facebookUrl" type="url" inputMode="url" className="input" maxLength={300} placeholder="https://facebook.com/…" autoComplete="off" />
              </div>
            </div>
          </ShowWhen>
          <div className="ops-form-row">
            {/* Required for office sales: checked on save, as it is hidden for Facebook ones. */}
            <ShowWhen field="channel" value="office">
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="office">
                  {t('office')}
                </label>
                <input id="office" name="office" className="input" minLength={2} maxLength={120} autoComplete="off" list="office-names" placeholder={t('officeHint')} />
                <datalist id="office-names">
                  {offices.map((o) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
              </div>
            </ShowWhen>
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="address">
                {t('address')}
              </label>
              <input id="address" name="address" className="input" maxLength={500} autoComplete="off" />
            </div>
          </div>
          <label className="field-label" htmlFor="customerNote">
            {t('customerNoteField')}
          </label>
          <input id="customerNote" name="customerNote" className="input" maxLength={300} />
        </fieldset>

        <fieldset>
          <legend>{t('items')}</legend>
          <p className="field-message">{t('itemsNote')}</p>
          <ItemRows
            max={OFFICE_ITEM_ROWS}
            sarees={options.sarees.map(option)}
            jackets={options.jackets.map(option)}
            labels={{
              item: t.raw('itemN') as string,
              quantity: t('quantity'),
              choose: t('choose'),
              sarees: t('sarees'),
              jacketsAlone: t('jacketsAlone'),
              addItem: t('addItem'),
              removeItem: t.raw('removeItem') as string,
            }}
          />
        </fieldset>

        <fieldset>
          <legend>{t('priceLegend')}</legend>
          <p className="field-message">{t('priceNote')}</p>
          <div className="ops-form-row">
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="discount">
                {t('discount')}
              </label>
              <input id="discount" name="discount" type="number" min={0} step={1} defaultValue={0} className="input ops-number-input" />
            </div>
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="discountReason">
                {t('discountReason')}
              </label>
              <input id="discountReason" name="discountReason" className="input" maxLength={200} placeholder={t('discountReasonHint')} />
            </div>
          </div>
          <label className="field-label" htmlFor="soldOn">
            {t('soldOn')}
          </label>
          <input id="soldOn" name="soldOn" type="date" className="input" required defaultValue={today} max={today} />
          <label className="field-label" htmlFor="note">
            {t('saleNote')}
          </label>
          <input id="note" name="note" className="input" maxLength={500} />
        </fieldset>

        <ShowWhen field="channel" value="facebook">
          <fieldset>
            <legend>{t('deliveryLegend')}</legend>
            <label className="field-label" htmlFor="deliveryAddress">
              {t('deliveryAddress')}
            </label>
            <textarea id="deliveryAddress" name="deliveryAddress" className="input" rows={3} maxLength={500} placeholder={t('deliveryAddressHint')} />
            <div className="ops-form-row">
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="courier">
                  {t('courier')}
                </label>
                <input id="courier" name="courier" className="input" maxLength={80} placeholder={t('courierHint')} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="trackingNumber">
                  {t('trackingNumber')}
                </label>
                <input id="trackingNumber" name="trackingNumber" className="input" maxLength={80} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="field-label" htmlFor="deliveryCharge">
                  {t('deliveryCharge')}
                </label>
                <input id="deliveryCharge" name="deliveryCharge" type="number" min={0} step={1} defaultValue={0} className="input ops-number-input" />
              </div>
            </div>
            <p className="field-message">{t('deliveryNote')}</p>
          </fieldset>
        </ShowWhen>

        <fieldset>
          <legend>{t('planLegend')}</legend>
          <p className="field-message">{t('planNote')}</p>
          <InstalmentRows
            max={MAX_INSTALMENTS}
            initial={2}
            today={today}
            labels={{
              due: t.raw('dueN') as string,
              amount: t.raw('amountN') as string,
              auto: t('auto'),
              add: t('addInstalment'),
              remove: t.raw('removeInstalment') as string,
            }}
          />
          <PlanTotals
            prices={prices}
            labels={{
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

        <fieldset>
          <legend>{t('firstPaymentLegend')}</legend>
          <div className="ops-form-row">
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="firstPayment">
                {t('amountPaidToday')}
              </label>
              <input id="firstPayment" name="firstPayment" type="number" min={0} step={1} defaultValue={0} className="input ops-number-input" aria-describedby="firstPayment-hint" />
              <p id="firstPayment-hint" className="field-message">
                {t('paidNowHint')}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="firstMethod">
                {t('method')}
              </label>
              <select id="firstMethod" name="firstMethod" className="input" defaultValue="cash">
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`methods.${m}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="field-label" htmlFor="firstReference">
                {t('reference')}
              </label>
              <input id="firstReference" name="firstReference" className="input" maxLength={100} />
            </div>
          </div>
        </fieldset>

        <div>
          <Button type="submit">{t('saveSale')}</Button>
        </div>
      </form>
    </div>
  );
}
