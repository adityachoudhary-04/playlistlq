import { Planner } from "@/components/planner/planner";
import "./planner.css";

import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/planner");

export default function PlannerPage() {
  return <Planner/>;
}
