import { SummaryView } from '../../office/summary/SummaryView';

/** Facebook sales totals (founder decision 2026-11-30). */
export default function OpsFacebookSummaryPage(props: { params: Promise<{ locale: string }> }) {
  return <SummaryView {...props} channel="facebook" />;
}
