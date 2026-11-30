import type { OpsSearchParams } from '../../shared';
import { NewSaleView } from './NewSaleView';

/** Record a sale made in the office (docs/4-architecture.md §3.13). */
export default function OpsNewOfficeSalePage(props: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams }) {
  return <NewSaleView {...props} channel="office" />;
}
