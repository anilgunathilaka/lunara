import type { OpsSearchParams } from '../../../shared';
import { CustomerView } from '../../../office/customers/[id]/CustomerView';

/** One Facebook customer (founder decision 2026-11-30). */
export default function OpsFacebookCustomerPage(props: { params: Promise<{ locale: string; id: string }>; searchParams: OpsSearchParams }) {
  return <CustomerView {...props} channel="facebook" />;
}
