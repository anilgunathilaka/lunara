import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Button } from '@/components/primitives/Button';
import { requireStaffPage } from '@/lib/ops/staff';
import { createBannerAction, moveBannerAction, updateBannerAction } from '@/lib/ops/banner-actions';
import { MAX_HERO_BANNERS, readBanners, type StoredBanner } from '@/lib/home/banners';
import { mediaUrl } from '@/lib/media/photos';
import { OpsFlash, SavingPopup, type OpsSearchParams } from '../shared';
import { DeleteBannerButton } from './DeleteBannerButton';

type T = Awaited<ReturnType<typeof getTranslations<'ops.banners'>>>;

/** Text, link and crop fields, shared by the add and edit forms. */
function BannerFields({ t, banner, prefix }: { t: T; banner?: StoredBanner; prefix: string }) {
  const id = (name: string) => `${prefix}-${name}`;
  return (
    <>
      <div className="flex flex-col gap-1">
        <label className="field-label" htmlFor={id('altEn')}>
          {t('altEn')}
        </label>
        <input id={id('altEn')} name="altEn" className="input" required minLength={3} maxLength={300} defaultValue={banner?.alt.en} />
        <p className="field-message">{t('altHint')}</p>
      </div>
      <div className="ops-form-row">
        <div className="flex flex-col gap-1">
          <label className="field-label" htmlFor={id('altSi')}>
            {t('altSi')}
          </label>
          <input id={id('altSi')} name="altSi" className="input" maxLength={300} defaultValue={banner?.alt.si} />
        </div>
        <div className="flex flex-col gap-1">
          <label className="field-label" htmlFor={id('altTa')}>
            {t('altTa')}
          </label>
          <input id={id('altTa')} name="altTa" className="input" maxLength={300} defaultValue={banner?.alt.ta} />
        </div>
      </div>
      <p className="field-message">{t('altOtherHint')}</p>
      <div className="ops-form-row">
        <div className="flex flex-col gap-1">
          <label className="field-label" htmlFor={id('href')}>
            {t('link')}
          </label>
          <input id={id('href')} name="href" className="input" maxLength={200} placeholder="/shop" defaultValue={banner?.href ?? '/shop'} pattern="/[^/].*|/" />
          <p className="field-message">{t('linkHint')}</p>
        </div>
        <div className="flex flex-col gap-1">
          <label className="field-label" htmlFor={id('focus')}>
            {t('focus')}
          </label>
          <select id={id('focus')} name="focus" className="input" defaultValue={banner?.focus ?? 'center'}>
            <option value="start">{t('focusStart')}</option>
            <option value="center">{t('focusCenter')}</option>
            <option value="end">{t('focusEnd')}</option>
          </select>
          <p className="field-message">{t('focusHint')}</p>
        </div>
      </div>
    </>
  );
}

function FileField({ id, name, label, hint, required }: { id: string; name: string; label: string; hint: string; required?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <input id={id} name={name} type="file" accept="image/jpeg,image/png,image/webp" className="input" required={required} />
      <p className="field-message">{hint}</p>
    </div>
  );
}

/**
 * Home hero banners (founder decision 2026-11-29): the banners at the top of
 * the home page, each with a desktop image and, optionally, a phone image.
 */
export default async function OpsBannersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: OpsSearchParams;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/banners`);
  const [banners, query, t] = await Promise.all([readBanners(), searchParams, getTranslations('ops.banners')]);
  const full = banners.length >= MAX_HERO_BANNERS;

  return (
    <div className="flex flex-col gap-6">
      <OpsFlash searchParams={query} popup />
      <p className="field-message" style={{ maxWidth: '68ch' }}>
        {t('intro')}
      </p>
      <p className="field-message" style={{ maxWidth: '68ch' }}>
        {t('sizes')}
      </p>

      <section className="flex flex-col gap-3" aria-labelledby="banners-heading">
        <h2 id="banners-heading" className="checkout-step-title">
          {t('heading', { count: banners.length, max: MAX_HERO_BANNERS })}
        </h2>
        {banners.length === 0 ? (
          <p className="field-message">{t('none')}</p>
        ) : (
          <ol className="ops-banner-list">
            {banners.map((banner, i) => (
              <li key={banner.id} className="ops-card ops-banner">
                <div className="ops-banner-head">
                  <span className="ops-order-number">{i + 1}</span>
                  <form action={moveBannerAction}>
                    <SavingPopup />
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={banner.id} />
                    <input type="hidden" name="direction" value="up" />
                    <Button type="submit" variant="tertiary" size="sm" className="ops-order-button" disabled={i === 0} aria-label={t('moveUp')}>
                      <ArrowUp className="icon icon-inline" aria-hidden="true" />
                    </Button>
                  </form>
                  <form action={moveBannerAction}>
                    <SavingPopup />
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={banner.id} />
                    <input type="hidden" name="direction" value="down" />
                    <Button
                      type="submit"
                      variant="tertiary"
                      size="sm"
                      className="ops-order-button"
                      disabled={i === banners.length - 1}
                      aria-label={t('moveDown')}
                    >
                      <ArrowDown className="icon icon-inline" aria-hidden="true" />
                    </Button>
                  </form>
                  <p className="ops-banner-alt">{banner.alt.en}</p>
                  <DeleteBannerButton id={banner.id} locale={locale} label={t('delete')} confirmText={t('deleteConfirm')} />
                </div>

                <div className="ops-banner-images">
                  <figure className="ops-banner-figure">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a preview of the stored banner, as it is */}
                    <img src={mediaUrl(banner.desktop)} alt="" className="ops-banner-desktop" loading="lazy" />
                    <figcaption className="field-message">{t('desktop')}</figcaption>
                  </figure>
                  <figure className="ops-banner-figure">
                    {banner.mobile ? (
                      // eslint-disable-next-line @next/next/no-img-element -- a preview of the stored banner, as it is
                      <img src={mediaUrl(banner.mobile)} alt="" className="ops-banner-mobile" loading="lazy" />
                    ) : (
                      <span className="ops-banner-mobile ops-banner-missing">{t('noPhone')}</span>
                    )}
                    <figcaption className="field-message">{t('phone')}</figcaption>
                  </figure>
                </div>
                <p className="field-message">
                  {t('linksTo')} <code>{banner.href}</code>
                </p>

                <details className="ops-banner-edit">
                  <summary className="text-link">{t('edit')}</summary>
                  <form action={updateBannerAction} className="ops-form">
                    <SavingPopup />
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="id" value={banner.id} />
                    <BannerFields t={t} banner={banner} prefix={banner.id} />
                    <div className="ops-form-row">
                      <FileField id={`${banner.id}-desktop`} name="desktop" label={t('replaceDesktop')} hint={t('desktopHint')} />
                      <FileField id={`${banner.id}-mobile`} name="mobile" label={t(banner.mobile ? 'replacePhone' : 'addPhone')} hint={t('phoneHint')} />
                    </div>
                    {banner.mobile && (
                      <label className="flex items-center gap-2">
                        <input type="checkbox" name="removeMobile" />
                        <span>{t('removePhone')}</span>
                      </label>
                    )}
                    <div>
                      <Button type="submit">{t('save')}</Button>
                    </div>
                  </form>
                </details>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="add-banner">
        <h2 id="add-banner" className="checkout-step-title">
          {t('addHeading')}
        </h2>
        {full ? (
          <p className="field-message">{t('full', { max: MAX_HERO_BANNERS })}</p>
        ) : (
          <form action={createBannerAction} className="ops-form">
            <SavingPopup />
            <input type="hidden" name="locale" value={locale} />
            <fieldset>
              <legend>{t('images')}</legend>
              <div className="ops-form-row">
                <FileField id="new-desktop" name="desktop" label={t('desktopImage')} hint={t('desktopNewHint')} required />
                <FileField id="new-mobile" name="mobile" label={t('phoneImage')} hint={t('phoneHint')} />
              </div>
            </fieldset>
            <fieldset>
              <legend>{t('details')}</legend>
              <BannerFields t={t} prefix="new" />
            </fieldset>
            <div>
              <Button type="submit">{t('add')}</Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
