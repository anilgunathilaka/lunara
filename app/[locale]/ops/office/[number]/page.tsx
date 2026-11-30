import type { OpsSearchParams } from '../../shared';
import { SaleView } from './SaleView';

/** One office sale (docs/4-architecture.md §3.13). */
export default function OpsOfficeSalePage(props: { params: Promise<{ locale: string; number: string }>; searchParams: OpsSearchParams }) {
  return <SaleView {...props} channel="office" />;
}
