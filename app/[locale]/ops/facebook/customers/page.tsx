import type { OpsSearchParams } from '../../shared';
import { CustomersView } from '../../office/customers/CustomersView';

/** Facebook customers (founder decision 2026-11-30). */
export default function OpsFacebookCustomersPage(props: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams }) {
  return <CustomersView {...props} channel="facebook" />;
}
