import type { OpsSearchParams } from '../shared';
import { SaleListView } from './SaleListView';

/** Office sales and what is still owed on them (docs/4-architecture.md §3.13). */
export default function OpsOfficePage(props: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams }) {
  return <SaleListView {...props} channel="office" />;
}
