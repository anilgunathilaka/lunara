import type { OpsSearchParams } from '../../shared';
import { CustomersView } from './CustomersView';

/** Office customers (docs/4-architecture.md §3.13). */
export default function OpsOfficeCustomersPage(props: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams }) {
  return <CustomersView {...props} channel="office" />;
}
