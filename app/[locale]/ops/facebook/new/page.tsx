import type { OpsSearchParams } from '../../shared';
import { NewSaleView } from '../../office/new/NewSaleView';

/** Record a sale made on Facebook: its own section (founder decision 2026-11-30). */
export default function OpsNewFacebookSalePage(props: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams }) {
  return <NewSaleView {...props} channel="facebook" />;
}
