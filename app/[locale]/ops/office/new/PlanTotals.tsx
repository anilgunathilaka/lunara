'use client';

import { useEffect, useRef, useState } from 'react';
import { formatPriceLKR } from '@/lib/pricing/format';
import { fillPlan } from '@/lib/office/plan';

interface PlanTotalsProps {
  /** Shop price of each item choice ("listing:<id>", "jacket:<id>"), as the page listed it. */
  prices?: Record<string, number>;
  /** An existing sale (changing its plan): its saved total and what has been paid. */
  fixed?: { total: number; paid: number };
  labels: {
    paidSoFar?: string; // "Paid so far: {paid}. Payments are applied to the plan in order."
    chooseItems: string;
    total: string; // "Sale total: {total}"
    totalDetail: string; // "{subtotal} for the items, less {discount} discount"
    even: string; // "Split evenly: {amounts}"
    rest: string; // "Blank instalments share the rest: {amounts}"
    entered: string; // "Entered {entered} of {total}."
    short: string; // "{diff} still to add."
    over: string; // "{diff} too much."
    match: string;
    partial: string; // the typed amounts leave too little for the blank ones
  };
}

interface Summary {
  subtotal: number;
  discount: number;
  total: number;
  count: number;
  amounts: (number | null)[];
}

/** One shared empty list, so the effect below doesn't re-run on every render. */
const NO_PRICES: Record<string, number> = {};

const fill = (pattern: string, values: Record<string, string>) => pattern.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
const num = (value: string | undefined) => {
  const n = Number((value ?? '').trim());
  return Number.isFinite(n) ? n : 0;
};

/**
 * A running guide under the instalment plan (founder decision 2026-11-29):
 * the sale total from the shop prices shown, what the instalments add up to,
 * and how far off they are. For an office sale it also fills "Amount paid
 * now" with instalment 1 whenever that changes; a Facebook sale starts at
 * 0. The server still prices the sale and checks the plan; this only saves
 * a round trip.
 */
export function PlanTotals({ prices = NO_PRICES, fixed, labels }: PlanTotalsProps) {
  const fixedTotal = fixed?.total;
  const ref = useRef<HTMLDivElement>(null);
  const lastAuto = useRef<number | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    const form = ref.current?.closest('form');
    if (!form) return;
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;

    const update = () => {
      let subtotal = 0;
      for (const element of Array.from(form.elements)) {
        if (!(element instanceof HTMLSelectElement) || !element.name.startsWith('item_') || !element.value) continue;
        const slot = element.name.slice('item_'.length);
        subtotal += (prices[element.value] ?? 0) * Math.max(1, Math.floor(num(field(`qty_${slot}`)?.value) || 1));
      }
      const discount = Math.max(0, Math.floor(num(field('discount')?.value)));
      if (fixedTotal !== undefined) subtotal = fixedTotal;
      // A Facebook sale's delivery charge is part of the total (founder decision 2026-11-30).
      const delivery = field('channel')?.value === 'facebook' ? Math.max(0, Math.floor(num(field('deliveryCharge')?.value))) : 0;
      const total = fixedTotal ?? Math.max(0, subtotal - discount + delivery);
      const count = Math.floor(num(field('instalments')?.value));
      const amounts = Array.from({ length: count }, (_, i) => {
        const raw = field(`amount_${i + 1}`)?.value.trim() ?? '';
        return raw === '' ? null : num(raw);
      });
      setSummary({ subtotal, discount, total, count, amounts });

      // "Amount paid now" follows instalment 1, but a hand-typed figure stays
      // until instalment 1 (or the total it is split from) changes again.
      const first = (total > 0 ? fillPlan(total, amounts)?.[0] : undefined) ?? amounts[0] ?? null;
      // Not for a Facebook sale: its money comes later, on delivery or by
      // transfer, so nothing is received when it is entered (founder decision 2026-12-01).
      const facebookSale = field('channel')?.value === 'facebook';
      if (!facebookSale && first !== null && first !== lastAuto.current) {
        const paid = field('firstPayment');
        if (paid) paid.value = String(first);
      }
      lastAuto.current = first;
    };

    update();
    form.addEventListener('input', update);
    form.addEventListener('change', update);
    // Rows added or removed change the fields without an input event.
    const observer = new MutationObserver((records) => {
      if (records.some((r) => !ref.current?.contains(r.target))) update();
    });
    observer.observe(form, { childList: true, subtree: true });
    return () => {
      form.removeEventListener('input', update);
      form.removeEventListener('change', update);
      observer.disconnect();
    };
  }, [prices, fixedTotal]);

  let lines: string[] = [];
  if (summary) {
    const { subtotal, discount, total, count, amounts } = summary;
    if (subtotal === 0) lines = [labels.chooseItems];
    else {
      lines.push(fill(labels.total, { total: formatPriceLKR(total) }));
      if (fixed && labels.paidSoFar && fixed.paid > 0) lines.push(fill(labels.paidSoFar, { paid: formatPriceLKR(fixed.paid) }));
      if (!fixed && discount > 0) lines.push(fill(labels.totalDetail, { subtotal: formatPriceLKR(subtotal), discount: formatPriceLKR(discount) }));
      const given = amounts.filter((a): a is number => a !== null);
      const plan = fillPlan(total, amounts);
      const list = (values: number[]) => values.map(formatPriceLKR).join(' + ');
      if (given.length === 0 && plan) lines.push(fill(labels.even, { amounts: list(plan) }));
      else if (given.length < count && plan) lines.push(fill(labels.rest, { amounts: list(plan) }));
      else if (given.length > 0) {
        const entered = given.reduce((n, a) => n + a, 0);
        const diff = total - entered;
        lines.push(
          `${fill(labels.entered, { entered: formatPriceLKR(entered), total: formatPriceLKR(total) })} ${
            diff === 0 ? labels.match : fill(diff > 0 ? labels.short : labels.over, { diff: formatPriceLKR(Math.abs(diff)) })
          }`,
        );
        if (given.length < count) lines.push(labels.partial);
      }
    }
  }

  return (
    <div ref={ref} className="ops-plan-totals" role="status" aria-live="polite">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
}
