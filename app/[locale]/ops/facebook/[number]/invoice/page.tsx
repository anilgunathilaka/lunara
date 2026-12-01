import { notFound, redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isPaymentMethod, SECTION_BASE } from '@/lib/office/channels';
import { officeSaleDetail } from '@/lib/ops/office';
import { requireStaffPage } from '@/lib/ops/staff';
import { InvoiceSheet } from '../../../InvoiceSheet';

/** A printable invoice for a Facebook sale (founder decision 2026-11-30), numbered with the FB number. */
export default async function OpsFacebookInvoicePage({ params }: { params: Promise<{ locale: string; number: string }> }) {
  const { locale, number } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/facebook/${number}/invoice`);
  const [found, t, tOffice, tSummary] = await Promise.all([
    officeSaleDetail(number),
    getTranslations('ops.invoice'),
    getTranslations('ops.office'),
    getTranslations('commerce.summary'),
  ]);
  if (!found) notFound();
  const { sale, balance } = found;
  // Office sales have no invoice page.
  if (sale.channel !== 'facebook') redirect(`/${locale}${SECTION_BASE.office}/${sale.number}`);
  const cancelled = sale.status !== 'active';
  const methods = [...new Set(sale.payments.filter((p) => !p.voidedAt).map((p) => p.method))];
  const due = cancelled ? 0 : Math.max(0, balance.outstanding);

  return (
    <InvoiceSheet
      locale={locale}
      number={sale.number}
      date={sale.soldOn}
      backHref={`/ops/facebook/${sale.number}`}
      customer={{ name: sale.customer.name, phone: sale.customer.phone, address: sale.deliveryAddress ?? sale.customer.address ?? '—' }}
      lines={sale.lines.map((line) => ({ key: line.id, title: line.title, quantity: line.quantity, unitPrice: line.unitPrice }))}
      rows={[
        { label: tSummary('subtotal'), amount: sale.subtotal },
        ...(sale.discount > 0 ? [{ label: `${tOffice('discount')}${sale.discountReason ? ` · ${sale.discountReason}` : ''}`, amount: -sale.discount }] : []),
        ...(sale.deliveryCharge > 0 ? [{ label: tOffice('deliveryCharge'), amount: sale.deliveryCharge }] : []),
      ]}
      total={sale.total}
      paid={balance.paid}
      due={due}
      dueLabel={t('due')}
      payment={methods.length > 0 ? methods.map((m) => (isPaymentMethod(m) ? tOffice(`methods.${m}`) : m)).join(', ') : t('notPaidYet')}
      cancelled={cancelled}
      schedule={due > 0 ? balance.instalments.filter((i) => i.remaining > 0).map((i) => ({ due: i.dueDate, amount: i.remaining })) : undefined}
    />
  );
}
