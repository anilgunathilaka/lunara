import type { OpsSearchParams } from '../../../shared';
import { CustomerView } from './CustomerView';

/** One office customer (docs/4-architecture.md §3.13). */
export default function OpsOfficeCustomerPage(props: { params: Promise<{ locale: string; id: string }>; searchParams: OpsSearchParams }) {
  return <CustomerView {...props} channel="office" />;
}
