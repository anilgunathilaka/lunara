'use client';

import { useState } from 'react';
import { Menu, ShoppingBag, Store, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { Header, type HeaderMegaMenu } from '@/components/layout/Header';
import type { AnnouncementBarProps } from '@/components/layout/AnnouncementBar';
import { Footer, type FooterLink, type FooterProps } from '@/components/layout/Footer';
import { MobileNav } from '@/components/layout/MobileNav';
import { WhatsAppAction } from '@/components/layout/WhatsAppAction';
import { SmoothScroll } from '@/components/motion/SmoothScroll';
import { FavouritesSync } from '@/components/account/FavouritesSync';
import { SlideOver } from '@/components/layout/SlideOver';
import { LanguageSelector, type LanguageSelectorProps } from '@/components/layout/LanguageSelector';
import { Link, usePathname } from '@/i18n/navigation';
import { CartProvider, useCart } from '@/lib/cart/CartContext';
import { FEATURES } from '@/lib/features';

export interface SiteChromeProps {
  languageLabels: LanguageSelectorProps['labels'];
  navLabels: Record<'home' | 'shop' | 'designYourOwn' | 'jacketMaterial' | 'support' | 'account' | 'accountShort' | 'cart' | 'menu', string>;
  closeLabel: string;
  whatsappHref: string;
  whatsappLabel: string;
  footerSupportLinks: FooterLink[];
  footerPolicyLinks: FooterLink[];
  footerHeadings: FooterProps['headings'];
  footerTrust: FooterProps['trust'];
  /** Facts for the strip above the header. */
  announcement?: AnnouncementBarProps;
  /** Panels under Shop and Support (docs/2-ui.md §7.2). */
  menus?: { shop?: HeaderMegaMenu; support?: HeaderMegaMenu };
  children: ReactNode;
}

/**
 * Persistent site chrome — Header, Footer, MobileNav, WhatsAppAction —
 * present on every page per docs/1-ux.md §2.2 nav rules ("Cart persistence",
 * "WhatsApp affordance ... reachable from every page", "Language selector
 * ... present in the header on every page"). Lives above {children} in
 * app/[locale]/layout.tsx rather than per-page, so no page has to remember
 * to wire it in.
 */
export function SiteChrome(props: SiteChromeProps) {
  return (
    <CartProvider>
      <SiteChromeInner {...props} />
    </CartProvider>
  );
}

function SiteChromeInner({
  languageLabels,
  navLabels,
  closeLabel,
  whatsappHref,
  whatsappLabel,
  footerSupportLinks,
  footerPolicyLinks,
  footerHeadings,
  footerTrust,
  announcement,
  menus,
  children,
}: SiteChromeProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();
  const { itemCount } = useCart();

  // The operations panel has its own frame (app/[locale]/ops/OpsChrome.tsx):
  // none of the store's header, footer, bars or WhatsApp button there.
  if (pathname === '/ops' || pathname.startsWith('/ops/')) return <>{children}</>;

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="sr-only focus:not-sr-only">
        {navLabels.menu}
      </a>

      <Header
        // Dropdowns hidden while FEATURES.headerMenus is off: plain links.
        shop={{ href: '/shop', label: navLabels.shop, menu: FEATURES.headerMenus ? menus?.shop : undefined }}
        designYourOwn={FEATURES.designYourOwn ? { href: '/design-your-own', label: navLabels.designYourOwn } : undefined}
        jacketMaterial={FEATURES.jacketMaterialPage ? { href: '/jacket-material', label: navLabels.jacketMaterial } : undefined}
        support={FEATURES.supportInHeader ? { href: '/support', label: navLabels.support, menu: FEATURES.headerMenus ? menus?.support : undefined } : undefined}
        account={{ href: '/account/start', label: navLabels.account, text: navLabels.accountShort }}
        cartHref="/cart"
        cartLabel={navLabels.cart}
        cartCount={itemCount}
        languageLabels={languageLabels}
        announcement={announcement}
      />

      {/* The space kept free for the phone bottom bar is inside the Footer
          (.site-footer-wrap), so it takes the footer's dark ground. */}
      <div className="site-content flex flex-1 flex-col">
        <main id="main-content" className="flex-1">
          {children}
        </main>

        <Footer
          supportLinks={footerSupportLinks}
          policyLinks={footerPolicyLinks}
          headings={footerHeadings}
          trust={footerTrust}
          languageLabels={languageLabels}
        />
      </div>

      <MobileNav
        homeHref="/"
        homeLabel={navLabels.home}
        shop={{ href: '/shop', label: navLabels.shop, icon: Store }}
        cart={{ href: '/cart', label: navLabels.cart, icon: ShoppingBag }}
        cartCount={itemCount}
        account={{ href: '/account/start', label: navLabels.accountShort, icon: User }}
        onMenuOpen={() => setMenuOpen(true)}
        menuLabel={navLabels.menu}
        menuIcon={Menu}
        activeHref={pathname}
      />
      <SlideOver
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={navLabels.menu}
        closeLabel={closeLabel}
      >
        <nav className="flex flex-col gap-4">
          <Link href="/shop" className="site-header-link" onClick={() => setMenuOpen(false)}>
            {navLabels.shop}
          </Link>
          {FEATURES.designYourOwn && (
            <Link href="/design-your-own" className="site-header-link" onClick={() => setMenuOpen(false)}>
              {navLabels.designYourOwn}
            </Link>
          )}
          {FEATURES.jacketMaterialPage && (
            <Link href="/jacket-material" className="site-header-link" onClick={() => setMenuOpen(false)}>
              {navLabels.jacketMaterial}
            </Link>
          )}
          {FEATURES.supportInHeader && (
            <Link href="/support" className="site-header-link" onClick={() => setMenuOpen(false)}>
              {navLabels.support}
            </Link>
          )}
          <Link href="/account/start" className="site-header-link" onClick={() => setMenuOpen(false)}>
            {navLabels.accountShort}
          </Link>
          <LanguageSelector labels={languageLabels} />
        </nav>
      </SlideOver>

      <WhatsAppAction href={whatsappHref} label={whatsappLabel} variant="floating" />
      {/* Smooth wheel scrolling on the store pages, not in the operations panel. */}
      <SmoothScroll />
      <FavouritesSync />
    </div>
  );
}
