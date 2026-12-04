import Image from 'next/image';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { productAdminList } from '@/lib/ops/products';
import { requireStaffPage } from '@/lib/ops/staff';
import { homeTopSellAction } from '@/lib/ops/home-actions';
import { moveProductAction } from '@/lib/ops/product-actions';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { getHomeTopSellVisible } from '@/lib/site/settings';
import { Button } from '@/components/primitives/Button';
import { formatPriceLKR } from '@/lib/pricing/format';
import { OpsFlash, SavingPopup, type OpsSearchParams } from '../shared';

/** Every saree product and jacket colour, live and archived (docs/4-architecture.md §3.10). */
export default async function OpsProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: OpsSearchParams;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/products`);
  const [data, query, t, tLevel, topSellVisible] = await Promise.all([
    productAdminList(),
    searchParams,
    getTranslations('ops.products'),
    getTranslations('product.stock'),
    // Until the site_setting table exists (migration 20261123130000), read as hidden.
    getHomeTopSellVisible().catch(() => false),
  ]);
  const topSellCount = data.sarees.filter((row) => row.active && row.topSeller).length;
  const level = (state: string) => (state === 'out' ? ` · ${tLevel('outOfStock')}` : state === 'low' ? ` · ${tLevel('lowStock')}` : '');

  return (
    <div className="flex flex-col gap-6">
      <OpsFlash searchParams={query} popup />
      <p className="field-message" style={{ maxWidth: '68ch' }}>
        {t('intro')}
      </p>

      {/* The home page's Top sell section (founder decision 2026-11-23): which
          sarees are ticked on each saree's page; here, the whole section on or off. */}
      <section className="flex flex-col gap-3" aria-labelledby="top-sell">
        <h2 id="top-sell" className="checkout-step-title">
          {t('topSellHeading')}
        </h2>
        <p className="field-message" style={{ maxWidth: '68ch' }}>
          {topSellVisible ? t('topSellShown', { count: topSellCount }) : t('topSellHidden')}
        </p>
        <form action={homeTopSellAction} className="ops-inline-form">
          <SavingPopup />
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="visible" value={topSellVisible ? 'false' : 'true'} />
          <Button type="submit" variant="secondary" size="sm">
            {topSellVisible ? t('topSellHide') : t('topSellShow')}
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="sarees">
        <div className="ops-inline-form">
          <h2 id="sarees" className="checkout-step-title">
            {t('sareesHeading', { count: data.sarees.length })}
          </h2>
          <Link href="/ops/products/new" className="btn focus-ring btn-primary btn-sm">
            {t('addSaree')}
          </Link>
          <Link href="/ops/products/categories" className="btn focus-ring btn-secondary btn-sm">
            {t('manageCategories')}
          </Link>
        </div>
        <p className="field-message">{t('orderNote')}</p>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">{t('shopOrder')}</th>
                <th scope="col">{t('photo')}</th>
                <th scope="col">{t('product')}</th>
                <th scope="col">{t('jacket')}</th>
                <th scope="col">{t('price')}</th>
                <th scope="col">{t('inStock')}</th>
                <th scope="col">{t('status')}</th>
                <th scope="col">
                  <span className="sr-only">{t('edit')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.sarees.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.position === null ? (
                      <span className="ops-muted" title={t('notInShop')}>
                        —
                      </span>
                    ) : (
                      <div className="ops-order">
                        <span className="ops-order-number">{row.position}</span>
                        {(['up', 'down'] as const).map((direction) => (
                          <form key={direction} action={moveProductAction}>
                            <SavingPopup />
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="id" value={row.id} />
                            <input type="hidden" name="direction" value={direction} />
                            <Button
                              type="submit"
                              variant="tertiary"
                              size="sm"
                              className="ops-order-button"
                              disabled={direction === 'up' ? row.position === 1 : row.position === data.onSaleCount}
                              aria-label={t(direction === 'up' ? 'moveUp' : 'moveDown', { name: row.name })}
                            >
                              {direction === 'up' ? <ArrowUp className="icon icon-inline" aria-hidden="true" /> : <ArrowDown className="icon icon-inline" aria-hidden="true" />}
                            </Button>
                          </form>
                        ))}
                      </div>
                    )}
                  </td>
                  <td>
                    <span className="ops-thumb">
                      {row.cover ? <Image src={row.cover} alt="" fill sizes="64px" unoptimized /> : null}
                    </span>
                  </td>
                  <td className="ops-cell-wrap">
                    <strong>{row.name}</strong>
                    {row.code && <span className="ops-muted"> · {row.code}</span>}
                    <br />
                    <span className="ops-muted">
                      <span className="ops-swatch" style={{ background: row.colourHex }} aria-hidden="true" />
                      {row.detail} · {row.sku}
                    </span>
                  </td>
                  <td className="ops-cell-wrap">{row.jacket}</td>
                  <td>
                    {/* What the customer pays, then its two parts (PRD v4.1). */}
                    <strong>{formatPriceLKR(row.price)}</strong>
                    <span className="ops-cell-note">
                      {t('priceParts', { saree: formatPriceLKR(row.sareePrice), jacket: formatPriceLKR(row.jacketPrice) })}
                    </span>
                  </td>
                  <td className={row.state === 'out' ? 'ops-status-out' : row.state === 'low' ? 'ops-status-low' : undefined}>
                    {row.quantity}
                    {level(row.state)}
                  </td>
                  <td>
                    {row.active ? (row.featured ? t('liveFeatured') : t('live')) : t('archived')}
                    {row.active && row.topSeller ? ` · ${t('topSellTag')}` : ''}
                  </td>
                  <td>
                    <Link href={`/ops/products/${row.id}`} className="btn focus-ring btn-secondary btn-sm">
                      {t('edit')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="jackets">
        <div className="ops-inline-form">
          <h2 id="jackets" className="checkout-step-title">
            {t('jacketsHeading', { count: data.jackets.length })}
          </h2>
          <Link href="/ops/products/jackets/new" className="btn focus-ring btn-primary btn-sm">
            {t('addJacket')}
          </Link>
        </div>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th scope="col">{t('product')}</th>
                <th scope="col">{t('jacketPrice')}</th>
                <th scope="col">{t('inStock')}</th>
                <th scope="col">{t('status')}</th>
                <th scope="col">
                  <span className="sr-only">{t('edit')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.jackets.map((row) => (
                <tr key={row.id}>
                  <td>
                    {/* Jackets are shown by their photograph (founder decision 2026-11-14). */}
                    {row.photo ? (
                      <span className="ops-thumb ops-thumb-inline">
                        <Image src={row.photo} alt="" fill sizes="64px" unoptimized />
                      </span>
                    ) : (
                      <span className="ops-swatch" style={{ background: row.colourHex }} aria-hidden="true" />
                    )}
                    <strong>{row.name}</strong>
                    <br />
                    <span className="ops-muted">
                      {row.sku} · {t('usedIn', { count: row.listings })}
                    </span>
                  </td>
                  <td>{formatPriceLKR(row.pairingAddOn)}</td>
                  <td className={row.state === 'out' ? 'ops-status-out' : row.state === 'low' ? 'ops-status-low' : undefined}>
                    {row.quantity}
                    {level(row.state)}
                  </td>
                  <td>{row.active ? t('live') : t('archived')}</td>
                  <td>
                    <Link href={`/ops/products/jackets/${row.id}`} className="btn focus-ring btn-secondary btn-sm">
                      {t('edit')}
                    </Link>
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
