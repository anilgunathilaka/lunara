import Image from 'next/image';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/primitives/Button';
import { setThresholdAction } from '@/lib/ops/actions';
import { inventoryRows } from '@/lib/ops/inventory';
import { requireStaffPage } from '@/lib/ops/staff';
import { formatPriceLKR } from '@/lib/pricing/format';
import { OpsFlash, SavingPopup, type OpsSearchParams } from '../shared';
import { StockAdjustFields } from './StockAdjustFields';
import { ConfirmAdjustForm } from './ConfirmAdjustForm';

/**
 * Inventory in one place (docs/4-architecture.md §3.12): STOCK_ITEM, the
 * single source of availability, with sold counts, value and history.
 * Adjustments are relative, reasoned and recorded; never an overwrite.
 */
export default async function OpsStockPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: OpsSearchParams;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/stock`);
  const [{ rows, totals }, query, tCol, tStock, tInv, tLevel, tProd] = await Promise.all([
    inventoryRows(),
    searchParams,
    getTranslations('ops.columns'),
    getTranslations('ops.stock'),
    getTranslations('ops.inventory'),
    getTranslations('product.stock'),
    getTranslations('ops.products'),
  ]);
  // Sarees and jackets apart, as on the Products page.
  const sarees = rows.filter((r) => r.kind === 'saree');
  const jackets = rows.filter((r) => r.kind === 'jacket');

  return (
    <div className="flex flex-col gap-4">
      <OpsFlash searchParams={query} popup />
      <p className="field-message" style={{ maxWidth: '68ch' }}>
        {tInv('intro')}
      </p>
      <dl className="ops-cost-summary" aria-label={tInv('summary')}>
        <div>
          <dt>{tInv('unitsOnHand')}</dt>
          <dd>{totals.units}</dd>
        </div>
        <div>
          <dt>{tInv('soldOnline')}</dt>
          <dd>{totals.soldOnline}</dd>
        </div>
        <div>
          <dt>{tInv('soldOffice')}</dt>
          <dd>{totals.soldOffice}</dd>
        </div>
        <div>
          <dt>{tInv('soldFacebook')}</dt>
          <dd>{totals.soldFacebook}</dd>
        </div>
        <div>
          <dt>{tInv('valueAtCost')}</dt>
          <dd>{formatPriceLKR(totals.costValue)}</dd>
        </div>
        <div>
          <dt>{tInv('valueAtPrice')}</dt>
          <dd>{formatPriceLKR(totals.priceValue)}</dd>
        </div>
      </dl>
      {totals.missingCost > 0 && (
        <p className="field-message ops-status-low" role="status">
          {tInv('missingCost', { count: totals.missingCost })}{' '}
          <Link href="/ops/costs" className="focus-ring">
            {tInv('enterCosts')}
          </Link>
        </p>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="inventory-sarees">
        <h2 id="inventory-sarees" className="checkout-step-title">
          {tProd('sareesHeading', { count: sarees.length })}
        </h2>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">{tProd('photo')}</th>
                <th scope="col">{tCol('item')}</th>
                <th scope="col">{tCol('inStock')}</th>
                <th scope="col">{tInv('soldOnline')}</th>
                <th scope="col">{tInv('soldOffice')}</th>
                <th scope="col">{tInv('soldFacebook')}</th>
                <th scope="col">{tInv('valueAtCost')}</th>
                <th scope="col">{tInv('valueAtPrice')}</th>
                <th scope="col">{tStock('adjust')}</th>
                <th scope="col">{tCol('lowAt')}</th>
              </tr>
            </thead>
            <tbody>
              {sarees.map((row) => (
                <tr key={row.sku}>
                  <td>
                    {/* The saree's photo, or the jacket's photograph (as on the Products page). */}
                    <span className="ops-thumb">{row.photo ? <Image src={row.photo} alt="" fill sizes="64px" unoptimized /> : null}</span>
                  </td>
                  <td>
                    <Link href={`/ops/stock/${encodeURIComponent(row.sku)}`} className="focus-ring">
                      <strong>{row.name}</strong>
                    </Link>
                    <br />
                    <span className="ops-muted">
                      {row.kind === 'saree' ? `${row.detail} · ${row.sku}` : row.sku}
                      {row.active ? '' : ` · ${tInv('archived')}`}
                    </span>
                    {row.kind === 'jacket' && (
                      <>
                        <br />
                        <span className="ops-muted">
                          {row.pairedWith.length > 0 ? tInv('pairedWith', { names: row.pairedWith.join(', ') }) : tInv('pairedWithNone')}
                        </span>
                      </>
                    )}
                  </td>
                  <td className={row.state === 'out' ? 'ops-status-out' : row.state === 'low' ? 'ops-status-low' : undefined}>
                    {row.quantity}
                    {row.state === 'out' ? ` · ${tLevel('outOfStock')}` : row.state === 'low' ? ` · ${tLevel('lowStock')}` : ''}
                  </td>
                  <td>{row.soldOnline}</td>
                  <td>{row.soldOffice}</td>
                  <td>{row.soldFacebook}</td>
                  <td>{row.costValue === null ? <span className="ops-status-low">{tInv('noCost')}</span> : formatPriceLKR(row.costValue)}</td>
                  <td>{formatPriceLKR(row.priceValue)}</td>
                  <td>
                    <ConfirmAdjustForm
                      className="ops-inline-form"
                      itemName={row.name}
                      quantity={row.quantity}
                      labels={{
                        add: tStock.raw('confirmAdd') as string,
                        remove: tStock.raw('confirmRemove') as string,
                        stock: tStock.raw('confirmStock') as string,
                        reason: tStock.raw('confirmReason') as string,
                      }}
                    >
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="sku" value={row.sku} />
                      <StockAdjustFields idPrefix={`adjust-${row.sku}`} itemName={row.name} compact />
                      <Button type="submit" size="sm" variant="secondary">
                        {tStock('save')}
                      </Button>
                    </ConfirmAdjustForm>
                  </td>
                  <td>
                    <form action={setThresholdAction} className="ops-inline-form">
                      <SavingPopup />
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="sku" value={row.sku} />
                      <input
                        className="input ops-number-input"
                        name="threshold"
                        type="number"
                        min={0}
                        step={1}
                        defaultValue={row.threshold}
                        aria-label={`${tCol('lowAt')} — ${row.name}`}
                      />
                      <Button type="submit" size="sm" variant="tertiary">
                        {tStock('save')}
                      </Button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="inventory-jackets">
        <h2 id="inventory-jackets" className="checkout-step-title">
          {tProd('jacketsHeading', { count: jackets.length })}
        </h2>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">{tProd('photo')}</th>
                <th scope="col">{tCol('item')}</th>
                <th scope="col">{tCol('inStock')}</th>
                <th scope="col">{tInv('soldOnline')}</th>
                <th scope="col">{tInv('soldOffice')}</th>
                <th scope="col">{tInv('soldFacebook')}</th>
                <th scope="col">{tInv('valueAtCost')}</th>
                <th scope="col">{tInv('valueAtPrice')}</th>
                <th scope="col">{tStock('adjust')}</th>
                <th scope="col">{tCol('lowAt')}</th>
              </tr>
            </thead>
            <tbody>
              {jackets.map((row) => (
                <tr key={row.sku}>
                  <td>
                    {/* The saree's photo, or the jacket's photograph (as on the Products page). */}
                    <span className="ops-thumb">{row.photo ? <Image src={row.photo} alt="" fill sizes="64px" unoptimized /> : null}</span>
                  </td>
                  <td>
                    <Link href={`/ops/stock/${encodeURIComponent(row.sku)}`} className="focus-ring">
                      <strong>{row.name}</strong>
                    </Link>
                    <br />
                    <span className="ops-muted">
                      {row.kind === 'saree' ? `${row.detail} · ${row.sku}` : row.sku}
                      {row.active ? '' : ` · ${tInv('archived')}`}
                    </span>
                    {row.kind === 'jacket' && (
                      <>
                        <br />
                        <span className="ops-muted">
                          {row.pairedWith.length > 0 ? tInv('pairedWith', { names: row.pairedWith.join(', ') }) : tInv('pairedWithNone')}
                        </span>
                      </>
                    )}
                  </td>
                  <td className={row.state === 'out' ? 'ops-status-out' : row.state === 'low' ? 'ops-status-low' : undefined}>
                    {row.quantity}
                    {row.state === 'out' ? ` · ${tLevel('outOfStock')}` : row.state === 'low' ? ` · ${tLevel('lowStock')}` : ''}
                  </td>
                  <td>{row.soldOnline}</td>
                  <td>{row.soldOffice}</td>
                  <td>{row.soldFacebook}</td>
                  <td>{row.costValue === null ? <span className="ops-status-low">{tInv('noCost')}</span> : formatPriceLKR(row.costValue)}</td>
                  <td>{formatPriceLKR(row.priceValue)}</td>
                  <td>
                    <ConfirmAdjustForm
                      className="ops-inline-form"
                      itemName={row.name}
                      quantity={row.quantity}
                      labels={{
                        add: tStock.raw('confirmAdd') as string,
                        remove: tStock.raw('confirmRemove') as string,
                        stock: tStock.raw('confirmStock') as string,
                        reason: tStock.raw('confirmReason') as string,
                      }}
                    >
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="sku" value={row.sku} />
                      <StockAdjustFields idPrefix={`adjust-${row.sku}`} itemName={row.name} compact />
                      <Button type="submit" size="sm" variant="secondary">
                        {tStock('save')}
                      </Button>
                    </ConfirmAdjustForm>
                  </td>
                  <td>
                    <form action={setThresholdAction} className="ops-inline-form">
                      <SavingPopup />
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="sku" value={row.sku} />
                      <input
                        className="input ops-number-input"
                        name="threshold"
                        type="number"
                        min={0}
                        step={1}
                        defaultValue={row.threshold}
                        aria-label={`${tCol('lowAt')} — ${row.name}`}
                      />
                      <Button type="submit" size="sm" variant="tertiary">
                        {tStock('save')}
                      </Button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
