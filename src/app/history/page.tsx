import { HistoryPage } from "@/components/history/history-page";

import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/history");

export default function Page() {
  return <HistoryPage/>;
}
