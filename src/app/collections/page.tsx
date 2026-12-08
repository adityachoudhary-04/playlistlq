import { Collections } from "@/components/productivity/collections";
import "../planner/planner.css";
import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/collections");

export default function Page() {
  return <Collections/>;
}
