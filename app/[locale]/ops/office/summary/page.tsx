import { SummaryView } from './SummaryView';

/** Office sales totals (founder decision 2026-11-29). */
export default function OpsOfficeSummaryPage(props: { params: Promise<{ locale: string }> }) {
  return <SummaryView {...props} channel="office" />;
}
