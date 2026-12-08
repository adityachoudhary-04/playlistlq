import { pageMetadata } from "@/lib/site";
export const metadata = pageMetadata("/privacy");

export default function Privacy() {
  const contact = process.env.PLAYLISTIQ_CONTACT_EMAIL?.trim();
  return <article className="panel privacy-page">
    <h1>Privacy and terms</h1>
    <p>PlaylistIQ uses YouTube API Services for live playlist lookups. By using live lookup, you agree to this privacy notice and the <a href="https://www.youtube.com/t/terms">YouTube Terms of Service</a>. Google processes requests under the <a href="https://policies.google.com/privacy">Google Privacy Policy</a>.</p>
    <h2>Data used for a lookup</h2>
    <p>Your browser extracts the playlist ID from your input. Our server sends that ID and the requested video IDs to Google to retrieve public or accessible unlisted metadata. The calculator uses the returned video durations and your playback settings to estimate your viewing time. Your browser contacts Google image servers to display thumbnails, which exposes ordinary connection information such as your IP address to Google.</p>
    <h2>Learning tools and sharing</h2>
    <p>Opening an embedded player connects your browser to YouTube. PlaylistIQ saves playback positions and completions locally. Collections, notes and manual timestamps are also stored in this browser and included in progress backups. Timer settings and clocks are stored separately.</p>
    <p>Calculator links share playlist identifiers, selected entries and playback settings. If the optional learning guide is enabled, choosing Generate sends the transcript you enter to OpenAI. For the built-in sample, it can also send selected sample titles. Live YouTube titles are excluded. See the <a href="https://openai.com/policies/privacy-policy/">OpenAI privacy policy</a> for provider data handling.</p>
    <h2>Storage and deletion</h2>
    <p>The server caches successful metadata lookups in memory for ten minutes. A short-lived request counter limits requests. Hosting providers may process connection and request logs. Treat an unlisted playlist link as private to the people who have it.</p>
    <p>Your browser stores your playlist IDs, selections, manual watch progress, activity, favorites, custom names and study preferences. PlaylistIQ has its own activity log. Your YouTube watch history stays on YouTube.</p>
    <p>Saved playlist previews include a title, thumbnail address, duration and entry count. Preview data expires after 24 hours and expired previews are removed the next time PlaylistIQ runs. Opening or refreshing a saved playlist reloads its details through the lookup service. Progress backups contain your local data and preferences.</p>
    <p>Remove individual entries or clear your local history on the <a href="/history">History page</a>. You can also clear site data in your browser. This does not change data on YouTube.</p>
    <p>The demo runs locally. Live lookup uses a server API key and does not request access to your Google account. You can review account permissions in <a href="https://myaccount.google.com/permissions">Google security settings</a>.</p>
    {contact && <p>For privacy questions or deletion requests, <a href={`mailto:${contact}`}>contact the site operator</a>.</p>}
  </article>;
}
