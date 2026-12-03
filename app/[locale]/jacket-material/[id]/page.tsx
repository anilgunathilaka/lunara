import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { SectionMarker } from '@/components/brand/SectionMarker';
import { Divider } from '@/components/primitives/Divider';
import { PriceDisplay } from '@/components/product/PriceDisplay';
import { StockState } from '@/components/product/StockState';
import { AddToCartFlow } from '@/components/commerce/AddToCartFlow';
import { getStandaloneJacket } from '@/lib/catalogue/queries';
import { PLACEHOLDER_IMAGE } from '@/lib/catalogue/types';
import { FEATURES } from '@/lib/features';
import { metresToYards } from '@/lib/format/length';

// Rendered per request: price and stock are live (docs/4-architecture.md §3.3).
export default async function JacketDetailPage({ params }: { params: Promise<{ locale: string; id: string }> }) {
  // Jacket material is not sold on its own (PRD v4.1): the page is off.
  if (!FEATURES.jacketMaterialPage) notFound();
  const { locale, id } = await params;
  setRequestLocale(locale);
  const jacket = await getStandaloneJacket(id);
  if (!jacket) notFound();

  const [t, tPdp, tJacket, tStock, tSlideover, tCart] = await Promise.all([
    getTranslations('jacketPage'),
    getTranslations('pdp'),
    getTranslations('product.jacket'),
    getTranslations('product.stock'),
    getTranslations('layout.slideover'),
    getTranslations('commerce.cart'),
  ]);

  const { pairsWith } = jacket;

  return (
    <div className="home-section">
      <div className="home-section-inner flex flex-col gap-8">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
          <div className="lg:flex-1">
            {jacket.swatchImageUrl ? (
              // The photograph as captured: no filter, overlay or tint.
              <div className="gallery-main">
                <Image
                  src={jacket.swatchImageUrl}
                  alt={`${jacket.materialName}, ${jacket.colourName}`}
                  fill
                  sizes="(min-width: 1024px) 50vw, 100vw"
                />
              </div>
            ) : (
              <div
                className="gallery-main"
                style={{ backgroundColor: jacket.swatchHex }}
                aria-label={`${jacket.materialName}, ${jacket.colourName}`}
              />
            )}
          </div>

          <div className="flex flex-col gap-4 lg:w-[380px]">
            <h1 className="checkout-step-title">{jacket.materialName}</h1>
            <p className="product-card-material">{jacket.colourName}</p>
            <StockState
              state={jacket.stockState}
              quantity={jacket.quantity}
              outOfStockLabel={tStock('outOfStock')}
              lowStockLabel={tStock('lowStock')}
              formatLeft={(count) => tStock('left', { count })}
            />
            <PriceDisplay amount={jacket.price} />

            <dl className="spec-list">
              <div className="spec-row">
                <dt className="spec-row-term">{t('composition')}</dt>
                <dd>{jacket.composition}</dd>
              </div>
              <div className="spec-row">
                <dt className="spec-row-term">{tJacket('pieceLength', { yards: metresToYards(jacket.pieceLengthMetres) })}</dt>
              </div>
            </dl>
            <p className="jacket-block-unstitched">{tJacket('shipsUnstitched')}</p>
            <p className="field-message" style={{ color: 'var(--lun-ink-muted)' }}>
              {t('deliveryNote')}
            </p>

            <AddToCartFlow
              disabled={jacket.stockState === 'out'}
              item={{
                ref: { kind: 'jacket', jacketColourwayId: jacket.id },
                designName: jacket.materialName,
                materialLabel: jacket.composition,
                jacketMaterialName: jacket.materialName,
                jacketColourName: jacket.colourName,
                unitPrice: jacket.price,
                quantity: 1,
                thumbnail: { src: PLACEHOLDER_IMAGE, alt: jacket.materialName },
                unstitched: true,
              }}
              addToCartLabel={tPdp('addToCart')}
              addedTitle={tSlideover('addedTitle')}
              closeLabel={tSlideover('close')}
              viewCartLabel={tPdp('viewCart')}
              keepShoppingLabel={tPdp('keepShopping')}
              editLabel={tCart('editDesign')}
              removeLabel={tCart('remove')}
              decreaseQuantityLabel={tCart('decreaseQuantity')}
              increaseQuantityLabel={tCart('increaseQuantity')}
              unstitchedLabel={tJacket('shipsUnstitched')}
            />
          </div>
        </div>

        {pairsWith.length > 0 && (
          <>
            <Divider />
            <div>
              <SectionMarker />
              <h2 className="home-section-title">{t('pairsWith')}</h2>
              <div className="flex flex-wrap gap-3" style={{ marginTop: 'var(--space-4)' }}>
                {pairsWith.map((saree) => (
                  <Link
                    key={saree.id}
                    href={FEATURES.designYourOwn ? `/design-your-own?jacket=${jacket.id}` : `/shop/${saree.id}`}
                    className="btn focus-ring btn-secondary btn-md"
                  >
                    {saree.name}
                  </Link>
                ))}
              </div>
              {FEATURES.designYourOwn && (
                <Link href={`/design-your-own?jacket=${jacket.id}`} className="btn focus-ring btn-tertiary btn-sm">
                  {t('seeAgainstSaree')}
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
