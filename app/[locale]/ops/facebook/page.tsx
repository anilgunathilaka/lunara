import type { OpsSearchParams } from '../shared';
import { SaleListView } from '../office/SaleListView';

/** Facebook sales and what is still owed on them: their own section (founder decision 2026-11-30). */
export default function OpsFacebookPage(props: { params: Promise<{ locale: string }>; searchParams: OpsSearchParams }) {
  return <SaleListView {...props} channel="facebook" />;
}
