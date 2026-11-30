import type { OpsSearchParams } from '../../shared';
import { SaleView } from '../../office/[number]/SaleView';

/** One Facebook sale (founder decision 2026-11-30). */
export default function OpsFacebookSalePage(props: { params: Promise<{ locale: string; number: string }>; searchParams: OpsSearchParams }) {
  return <SaleView {...props} channel="facebook" />;
}
