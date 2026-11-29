'use client';

import Image from 'next/image';
import type { LucideIcon } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Icon } from '@/components/primitives/Icon';
import { cn } from '@/lib/utils';

export interface MobileNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export interface MobileNavProps {
  /** The centre button: the Lunara emblem, to the home page. */
  homeHref: string;
  homeLabel: string;
  shop: MobileNavItem;
  /** The same bag icon as the desktop header's cart. */
  cart: MobileNavItem;
  cartCount?: number;
  account: MobileNavItem;
  /** Opens the secondary menu (Support, language …) — a SlideOver. */
  onMenuOpen: () => void;
  menuLabel: string;
  menuIcon: LucideIcon;
  activeHref: string;
}

/** Whether `href` is the page shown, or a page under it (not for home). */
function isActive(href: string, active: string): boolean {
  if (href === '/') return active === '/';
  return active === href || active.startsWith(`${href}/`);
}

/**
 * The phone bottom bar (founder decision 2026-11-29, after a reference
 * screenshot): one floating dark plum pill — Shop and Cart, the Lunara
 * emblem (home) in the middle, Account and Menu. The page shown opens into
 * a lighter pill with its name beside the icon. Phones only (md:hidden).
 */
export function MobileNav({
  homeHref,
  homeLabel,
  shop,
  cart,
  cartCount,
  account,
  onMenuOpen,
  menuLabel,
  menuIcon: MenuIcon,
  activeHref,
}: MobileNavProps) {
  const link = (item: MobileNavItem, badge?: number) => {
    const active = isActive(item.href, activeHref);
    return (
      <Link
        href={item.href}
        className={cn('mobile-nav-item focus-ring', active && 'mobile-nav-item-active')}
        aria-label={badge ? `${item.label} (${badge})` : item.label}
        aria-current={active ? 'page' : undefined}
      >
        <span className="mobile-nav-dot">
          <Icon icon={item.icon} size="touch" />
          {badge ? (
            <span className="mobile-nav-badge" aria-hidden="true">
              {badge}
            </span>
          ) : null}
        </span>
        <span className="mobile-nav-label" aria-hidden="true">
          {item.label}
        </span>
      </Link>
    );
  };
  const homeActive = isActive(homeHref, activeHref);

  return (
    <nav className="mobile-nav md:hidden" aria-label="Primary">
      <div className="mobile-nav-items">
        {link(shop)}
        {link(cart, cartCount)}
        <Link
          href={homeHref}
          className={cn('mobile-nav-item focus-ring', homeActive && 'mobile-nav-item-active')}
          aria-label={homeLabel}
          aria-current={homeActive ? 'page' : undefined}
        >
          <span className="mobile-nav-dot">
            <Image src="/brand/lunara-emblem.webp" alt="" width={128} height={128} className="mobile-nav-emblem" unoptimized />
          </span>
          <span className="mobile-nav-label" aria-hidden="true">
            {homeLabel}
          </span>
        </Link>
        {link(account)}
        <button type="button" className="mobile-nav-item focus-ring" onClick={onMenuOpen} aria-label={menuLabel}>
          <span className="mobile-nav-dot">
            <Icon icon={MenuIcon} size="touch" />
          </span>
        </button>
      </div>
    </nav>
  );
}
