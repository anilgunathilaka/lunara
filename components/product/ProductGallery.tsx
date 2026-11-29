'use client';

import { useRef, useState } from 'react';
import Image from 'next/image';
import { PHOTO_QUALITY } from '@/lib/media/quality';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Icon } from '@/components/primitives/Icon';
import { cn } from '@/lib/utils';

export interface GalleryAsset {
  type: 'image' | 'video';
  src: string;
  alt: string;
  /** Marks the one unedited daylight frame published as the colour reference. */
  isReferenceFrame?: boolean;
}

export interface ProductGalleryProps {
  /** Full drape → pallu detail → border close-up → texture macro → reference frame → video. */
  assets: GalleryAsset[];
  /** Already translated, e.g. "Colour reference". */
  referenceFrameLabel: string;
  /** "Previous photo" / "Next photo": shows arrows beneath the photograph. */
  arrows?: { previous: string; next: string };
}

/** Share of the photo's width a swipe or drag must travel to change photo. */
const SWIPE_SHARE = 0.15;

/**
 * docs/3-components.md §3.4. No filter, overlay, gradient, watermark or
 * animated transition on any product image — the active asset just swaps.
 *
 * Swipe on a phone, drag with a mouse, or use the arrow keys to move between
 * photographs (founder decision 2026-11-29). The photograph swaps when the
 * finger or button lifts: it never slides (§3.4 prohibits animated
 * transitions). Vertical scrolling and pinch-to-zoom stay with the browser.
 */
export function ProductGallery({ assets, referenceFrameLabel, arrows }: ProductGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const active = assets[activeIndex];
  if (!active) return null;

  const go = (step: number) => setActiveIndex((i) => Math.min(assets.length - 1, Math.max(0, i + step)));

  return (
    <div className="flex flex-col gap-2">
      <div
        className="gallery-main focus-ring"
        tabIndex={assets.length > 1 ? 0 : undefined}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') go(1);
          else if (event.key === 'ArrowLeft') go(-1);
          else return;
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          // Main button or a touch; never the video's own controls.
          if (assets.length < 2 || event.button !== 0 || (event.target as HTMLElement).tagName === 'VIDEO') return;
          start.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        }}
        onPointerUp={(event) => {
          const from = start.current;
          start.current = null;
          if (!from || from.id !== event.pointerId) return;
          const dx = event.clientX - from.x;
          const dy = event.clientY - from.y;
          // Mostly sideways, and far enough: a swipe, not a tap or a scroll.
          if (Math.abs(dx) < event.currentTarget.clientWidth * SWIPE_SHARE || Math.abs(dx) < Math.abs(dy)) return;
          go(dx < 0 ? 1 : -1);
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        // A dragged photograph must not lift out as a browser image drag.
        onDragStart={(event) => event.preventDefault()}
      >
        {active.type === 'video' ? (
          <video src={active.src} muted loop playsInline controls aria-label={active.alt} />
        ) : (
          <Image src={active.src} alt={active.alt} fill sizes="(min-width: 768px) 50vw, 100vw" quality={PHOTO_QUALITY} />
        )}
        {active.isReferenceFrame && (
          <span className="gallery-reference-label absolute left-2 top-2">
            {referenceFrameLabel}
          </span>
        )}
      </div>

      {/* Desktop (≥768px): thumbnail strip, click-to-zoom (zoom handled by the caller / a future lightbox). */}
      <div className="gallery-thumbs hidden md:flex" role="tablist" aria-label={referenceFrameLabel}>
        {assets.map((asset, index) => (
          <button
            key={index}
            type="button"
            role="tab"
            aria-selected={index === activeIndex}
            className={cn('gallery-thumb', index === activeIndex && 'gallery-thumb-active')}
            onClick={() => setActiveIndex(index)}
          >
            {asset.type === 'video' ? (
              <video src={asset.src} muted aria-hidden="true" />
            ) : (
              <Image src={asset.src} alt="" fill sizes="64px" />
            )}
          </button>
        ))}
      </div>

      {/* Beneath the photograph, never over it (founder decision 2026-11-30): the dots
          (phones) in the middle, the arrows at the right, as on the home banner. */}
      <div className="gallery-controls">
        {/* Mobile (<768px): dot indicators for the swipeable full-bleed view. */}
        <div className="gallery-dots flex md:hidden" role="tablist" aria-label={referenceFrameLabel}>
          {assets.map((asset, index) => (
            <button
              key={index}
              type="button"
              role="tab"
              aria-selected={index === activeIndex}
              aria-label={asset.alt}
              className={cn('gallery-dot', index === activeIndex && 'gallery-dot-active')}
              onClick={() => setActiveIndex(index)}
            />
          ))}
        </div>
        {arrows && assets.length > 1 && (
          <div className="gallery-arrows">
            <button type="button" className="gallery-arrow focus-ring" onClick={() => go(-1)} disabled={activeIndex === 0} aria-label={arrows.previous}>
              <Icon icon={ArrowLeft} size="inline" />
            </button>
            <button
              type="button"
              className="gallery-arrow focus-ring"
              onClick={() => go(1)}
              disabled={activeIndex === assets.length - 1}
              aria-label={arrows.next}
            >
              <Icon icon={ArrowRight} size="inline" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
