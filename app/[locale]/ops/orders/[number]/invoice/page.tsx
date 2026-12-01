import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isDistrictId } from '@/lib/commerce/delivery';
import { isOrderPaid } from '@/lib/ops/paid';
import { getOrderDetail } from '@/lib/ops/queries';
import { requireStaffPage } from '@/lib/ops/staff';
import { InvoiceSheet } from '../../../InvoiceSheet';

/** A printable invoice for an online order (founder decision 2026-11-30), numbered with the order number. */
export default async function OpsOrderInvoicePage({ params }: { params: Promise<{ locale: string; number: string }> }) {
  const { locale, number } = await params;
  setRequestLocale(locale);
  await requireStaffPage(locale, `/${locale}/ops/orders/${number}/invoice`);
  const order = await getOrderDetail(number);
  if (!order) notFound();
  const [t, tSummary, tPayment, tDistricts, tDrape] = await Promise.all([
    getTranslations('ops.invoice'),
    getTranslations('commerce.summary'),
    getTranslations('commerce.payment'),
    getTranslations('districts'),
    getTranslations('configurator.drape'),
  ]);
  const cod = order.paymentMethod === 'cod';
  const cancelled = order.status === 'cancelled';
  const paid = isOrderPaid(order.status, order.paymentMethod) ? order.total : 0;

  return (
    <InvoiceSheet
      locale={locale}
      number={order.number}
      date={order.createdAt}
      backHref={`/ops/orders/${order.number}`}
      customer={{
        name: order.customerName,
        phone: order.phone,
        email: order.email,
        address: `${order.addressLine}, ${isDistrictId(order.district) ? tDistricts(order.district) : order.district}`,
      }}
      lines={order.lines.map((line) => ({
        key: line.id,
        title: line.title,
        detail: line.drape ? tDrape(line.drape) : undefined,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
      }))}
      rows={[
        { label: tSummary('subtotal'), amount: order.subtotal },
        { label: tSummary('deliveryFee'), amount: order.deliveryFee },
        ...(order.codFee > 0 ? [{ label: tSummary('codFee'), amount: order.codFee }] : []),
      ]}
      total={order.total}
      paid={paid}
      due={cancelled ? 0 : order.total - paid}
      dueLabel={cod ? t('dueOnDelivery') : t('due')}
      payment={cod ? tPayment('cod') : tPayment('bankTransfer')}
      cancelled={cancelled}
    />
  );
}
