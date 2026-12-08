import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/faq");
const answers = [
  ["Which playlists can I calculate?", "Paste a public or accessible unlisted YouTube playlist link or ID. Private playlists require account access and cannot be loaded here. The sample works without credentials."],
  ["Why are some durations missing?", "Deleted or private videos, ongoing streams and videos without a reported duration may appear in a playlist. Only known durations contribute to time totals."],
  ["How does playback speed affect watch time?", "A 30-minute video takes 20 minutes at 1.5x. Individual speed settings override the playlist speed. To find the speed needed for a time limit, enter your available watching minutes in the calculator."],
  ["Does the planner include breaks?", "Yes. Set your daily budget, study days, breaks and time for notes, practice or revision. Deadline mode shows whether your workload fits."],
  ["How do I move progress to another device?", "Export a JSON backup in History, then import it in the other browser. Import replaces existing local progress after confirmation."],
  ["What does a share link include?", "Links include playlist identifiers, selection settings and playback speeds. Personal notes and watch progress stay in your browser. Anyone with a link may see an unlisted playlist ID."],
];
export default function FAQ() {
  return <article className="panel privacy-page"><h1>Frequently asked questions</h1>
    {answers.map(([question,answer]) => <section key={question}><h2>{question}</h2><p>{answer}</p></section>)}</article>;
}
