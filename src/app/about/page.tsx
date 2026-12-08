import Link from "next/link";
import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/about");
export default function About() {
  return <article className="panel privacy-page"><h1>About PlaylistIQ</h1>
    <p>PlaylistIQ helps you decide how much time to set aside for a YouTube playlist. Start with a playlist link or use the sample to explore the calculator.</p>
    <h2>How viewing time is calculated</h2><p>For each selected video, PlaylistIQ divides its duration by its playback speed and adds the results. You can give a difficult lesson more time by changing its individual speed.</p>
    <h2>From watching to studying</h2><p>The study planner adds time for notes, practice, revision and breaks. Longer lessons can span several days with a timestamp showing where to resume.</p>
    <h2>Your learning record</h2><p>Progress and collections are saved in this browser. You can export a backup from History and import it on another device.</p>
    <p><Link href="/">Open the calculator</Link> · <Link href="/faq">Read the FAQ</Link></p></article>;
}
