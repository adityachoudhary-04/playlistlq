import { CompareWorkspace } from "@/components/compare/compare-workspace";
import "../planner/planner.css";

import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/compare");

export default function Page() {
  return <CompareWorkspace/>;
}
