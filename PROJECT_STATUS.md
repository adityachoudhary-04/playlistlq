# PlaylistIQ project status

## Independent release review · 8 December 2026

**Deployment decision: hold public release.** The reviewed build is ready for an operator-controlled preview. The calculator, planner, recovery flows and browser persistence passed local release checks. A successful live Google lookup with the deployment credential, key rotation evidence and a current dependency advisory scan remain outstanding. The current build also has an empty sitemap and no operator contact on its privacy page.

### Findings and fixes

No critical defect was verified in the application code. The following severities reflect user impact before the fixes.

| Severity | Finding and evidence | Resolution |
| --- | --- | --- |
| High | A tab saved its entire in-memory history over the shared browser copy. A stale edit could erase newer progress, notes or deletions from another tab. Ordinary edits could also replace an unreadable saved copy. | `study-source.tsx` synchronizes clean tabs and checks the last observed snapshot before saving. Web Locks serialize competing writers on supported browsers. A conflicting edit stays in its tab with an export warning. Explicit recovery controls can replace unreadable data. A two-tab Chrome test checked both the winning copy and the losing tab's export. |
| High | The planner form accepted a five-digit year that invalidated the entire saved history on reload. Separately, the YouTube parser accepted occurrence IDs containing punctuation that the backup, selection and collection schemas rejected. | The form and storage reader now share civil-date validation. The reader recovers existing records when an older planner preference is invalid. Lookup, bookmarks, progress and sharing now accept the same guarded occurrence IDs. Regression fixtures cover a padded occurrence ID and previously saved planner data. |
| High | The app advised users with full storage to export their changes. A valid 2,087,874-character backup exported successfully and failed its own importer. | `progress-store.ts` and History now support recovery backups up to 8 million UTF-16 code units. The app rejects further edits that would exceed that recovery limit and retains the last exportable state. The normal local persistence limit remains 2 million units. A restored library above that size remains tab-only until reduced. |
| Medium | With 5,000 videos of 1,020 seconds at 1.11×, the planner reported an achievable March 19 deadline yet put a fraction of a second on March 20. | Compensated sums for the complete workload and each study day eliminate the extra session in this regression. The generated schedule accounts for all 5,000 completions. |
| Medium | A stream of distinct upstream page tokens could consume requests and retain rows until the 48-second timeout. Failed parallel detail requests left sibling requests running. | `server/youtube/lookup.ts` now caps a lookup at 200 item pages, validates the 50-item response bound and cancels sibling detail requests after a failure. An over-limit lookup returns a size error. A 5,000-entry fixture completed normally in 201 upstream calls. |
| Medium | Recalculating a restored playlist cleared the ID used by Retry when the lookup failed. | The calculator retains the submitted input. Chrome checked a credentials failure, retry of the same ID and recovery to the offline sample. |

### Open findings and release conditions

| Severity | Remaining issue | Practical consequence |
| --- | --- | --- |
| High · operational | The earlier project record reports an exposed YouTube key. The local Git repository has no commits or remote, so it supplies no historical evidence of the exposure or its remediation. Current project files and public build assets passed a scan for the configured key values. | Confirm revocation or rotation in Google Cloud, restrict the replacement key to the YouTube Data API and verify a live multi-page lookup from the intended host before opening access. |
| Medium | Google and the optional AI provider have per-instance application rate limits. Cold starts and independent replicas do not share counters or cache entries. | Confirm provider quotas and spending limits for the expected load. A 200-page limit and a 4 MiB response cap bound a single lookup. Large or slow playlists can still return a visible error. |
| Medium | On leaving and re-entering Compare, playlists survive, but the alternate speed and duplicate policy reset. Chrome observed 2× and duplicate exclusion revert to calculator speed and inclusion. Shared comparison selections are also held in component state. | Totals can change across navigation. Reapply the controls or reopen the shared comparison to recover the desired inputs. |
| Medium | The calculator pages its video list. Collections render every entry and its controls at once. Schedule details render the selected month's segments even while the individual days are collapsed. | Very large collections or many short videos in a single month can produce a large DOM. Mobile low-memory performance at this scale remains unmeasured. |
| Low | Collection rows repeat the accessible names “Completed” and “Remove” across videos. | Screen-reader users navigating by control name alone lack the associated lesson title. Keyboard navigation, skip links and light/dark layouts were exercised. A full assistive-technology audit remains open. |
| Low | The separate browser-test package has no lockfile, and the clean install emitted an end-of-support warning for ESLint 9.39.5. | Generate and pin the browser lockfile with registry access, audit both dependency trees and schedule the tooling update. Each direct runtime dependency had an identifiable use, including the Recharts peer dependency `react-is`. |

### Independently executed checks

| Check | Result |
| --- | --- |
| Install and build | An isolated Windows `npm ci --offline` installed 424 packages from the root manifest and lockfile. `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` passed on Node 26.13.0. The original 159 unit/integration tests passed before changes. The final suite passed 165 across nine files. Next generated 14 static outputs and two dynamic API routes. |
| YouTube and playback | The fixture suite covered occurrence order, repeats, overlapping pages, unavailable durations, empty results, errors, request deduplication and cache expiry. A 5,000-entry browser case rendered 25 initial rows. A selection of two 120-second entries at 1.5× and 4× produced exactly 110 seconds. Filtering, selecting and changing speed used one initial lookup, and the state survived reload. Google's API documents these identifiers as strings and supports up to 50 video IDs per detail lookup. [Playlist items](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems) · [Video details](https://developers.google.com/youtube/data/reference/rest/v3/videos/list) |
| Scheduling | A separate seeded run exercised 160 mixed-speed schedules. All 146 feasible cases finished within the requested number of days. No case exceeded its daily budget by more than one microsecond. |
| Browser and HTTP | All 10 Chrome workflows passed against both routed production assets and an actual local Next production HTTP server, with controlled playlist responses. The suite covered 320, 768 and 1,440 px layouts, theme, keyboard entry, persistence, collections, comparison, timers, mocked player events and exports. Eight content routes, robots, sitemap and social image returned HTTP 200. Invalid API input returned 400. The installed Playwright Core 1.65.1 driver ran Chrome 158 because the declared Playwright 1.57.0 package was unavailable locally and registry DNS failed. |
| Print | Chrome generated a one-page sample selection PDF and a two-page study schedule. Extracted text in both included the first and last lessons. Third-party PDF readers and physical print layouts were outside this check. |
| Credentials and services | A scan of 58 public build files and 87 project files found no configured credential value. The compiled playlist handler returned a sanitized 503 with the key removed and a sanitized 502 network error on the configured live request. The disabled AI endpoint returned HTTP 200 with `enabled: false`. The optional guide and embedded player have fixture coverage. Live model generation and publisher playback restrictions still require provider access. |
| Dependencies | All 98 runtime lockfile entries had integrity metadata. Root `npm audit` could not reach the npm advisory service. The browser audit also requires its missing lockfile. Integrity checks and a passing build cannot establish vulnerability status. |

**Next release step.** Build a clean Linux/Vercel preview from a recorded revision using the intended Node version. Supply the monitored contact and public HTTPS origin, verify canonical and sitemap URLs, complete both advisory scans and exercise the restricted replacement key on the preview. Check a permitted and a restricted YouTube embed. Verify live guide generation only if enabling AI. No hosted deployment or credential rotation was performed during this review.

## Phase checkpoint

Phases 1 through 7 are implemented. The final production audit and Vercel preparation are recorded below. The calculator supports a key-free sample and live server-side YouTube lookup. Study Planner is available at /planner, History at /history, comparison and combined calculations at /compare, and learning collections at /collections. The privacy page describes data handling.

Phase 3 expands the calculator with 11 speed presets, a custom 0.25×–4× slider and number input, per-video overrides, three duration formats and a comparison table. The overview shows original, average, median, shortest and longest durations for the selection. The playback panel shows adjusted duration and time saved or added.

Selections and overrides use playlist item IDs, so duplicate video entries remain independent. A range replaces the selection and uses inclusive, one-based YouTube positions. Search, duration filters, sorting and paging only change the visible rows. The list renders up to 25 rows per page. Per-video overrides take precedence over the global speed, including in the comparison table, and clearing a row's speed restores the global speed. Cumulative time follows original playlist order and sums only selected entries with known durations.

## Phase 4 study planner

Use **Plan this selection** on the calculator or open **Study Planner** in the navigation. The two pages share the loaded playlist, selected occurrence IDs, playback speed and overrides in a React context. After a reload PlaylistIQ can reopen the last active playlist and its local selection. Selection and playback edits update the schedule immediately. Use **Regenerate schedule** to apply date, budget, break and activity edits. Planner configuration persists in the local library. Planning runs locally.

- **Daily budget.** The budget covers watching, notes, practice, revision and breaks. The scheduler consumes the selection in playlist order, filling each eligible date up to its budget. It splits a video at the source timestamp where the session ends. A per-item speed override takes precedence over the global speed. Duplicate videos have independent playlist item IDs.
- **Learning time.** Notes, coding/practice and revision are configured in minutes per hour of speed-adjusted watching. Each segment gets its proportional share. Breaks follow intervals of combined watching and learning time and reset each day. A session ending at the interval boundary has no trailing break. A session may end early if a break would leave no working time.
- **Deadline.** Start and target dates are inclusive civil dates in the user's calendar. The planner intersects preferred weekdays with the weekend setting. It divides total adjusted viewing evenly among eligible dates, then adds learning time and breaks to test the daily budget. Weekly workload averages the required total over Monday-based calendar weeks containing an eligible date. Daily video targets average playlist occurrences per eligible day. Expand any day to see its actual assigned videos and source timestamps.
- **Infeasible schedules.** A deadline above the budget shows the required pace and the earliest feasible schedule under the current budget. An interval containing zero eligible dates has no calculable required pace. Empty selections, missing durations, invalid dates, an empty weekday pattern and workloads beyond 3,660 calendar days produce a visible explanation. Known zero-duration entries are kept.
- **Presentation.** The calendar, stacked workload chart and daily details show one scheduled month at a time. Clicking a study date opens its daily list. Printing includes every scheduled month and video segment. Displayed times round to whole seconds. The scheduler retains fractional seconds internally.

## Phase 5 progress and history

- Open a video’s **Progress** controls to mark it watched, undo a completion, mark earlier entries watched, or save the source position in seconds. The resume link opens YouTube at the saved timestamp. Playlist item IDs keep repeated entries independent. Marking a day’s study target complete records activity separately from video completion.
- Progress measures completed occurrence counts and known viewing duration. Remaining time subtracts saved source seconds and divides each video’s remainder by its effective playback speed. Unknown durations are excluded from time totals. The estimated finish date uses the playlist’s remaining workload and current planner settings in daily-budget mode.
- **Plan remaining selection** skips completed entries and starts partial videos at their saved position. A remaining-only schedule starts on or after today. It retains the selected playlist order and speed overrides. The original planner mode can schedule full selected videos. Daily target flags are per playlist and calendar date.
- Daily activity records newly logged source minutes and completions on the device’s local date. Corrections affect current totals while past activity remains until reset. A streak counts consecutive activity dates ending today or yesterday. Marking a target also counts as activity.
- History saves a playlist on successful lookup or when the demo is used explicitly or edited. Open and Refresh use the normal cached lookup. History supports search, sort, favorite, custom name, delete and clear. Restore replaces the local library after validation and confirmation. Export contains user data and preferences. Open restored playlists to refresh their details.
- The `playlistiq.library` envelope uses a version 1 schema. It migrates the Phase 4 playback speed and planner settings on first use. It stores no credentials. Unreadable storage surfaces a message. Failed writes preserve current changes in memory so they can still be exported. The store is per browser origin with last-write behavior across tabs.
- Saved cards cache only a limited preview for 24 hours: title, thumbnail URL, known duration and entry count. Expired previews are removed on load or while the app is open. The detailed playlist stays in memory. User data survives preview expiry. Opening or refreshing a playlist retrieves current metadata subject to the existing ten-minute server cache. PlaylistIQ records progress manually on this device.

## Phase 6 analytics and comparison

- Expand **Playlist analytics** below the calculator results. Duration ranges are under 10 minutes, 10 to under 30, 30 to under 60, and 60 or more. Mean, median, minimum and maximum use known source durations, including legitimate zeroes. Cumulative time follows original positions and shows source and speed-adjusted viewing time. The graph samples up to 120 points and retains the first and last timed entries. The speed curve holds per-video overrides fixed.
- The watched and unwatched chart uses actual source duration and partial progress. Its caption also reports adjusted remaining viewing time. The daily workload covers unfinished selected content using planner settings and includes separate watching, learning and break series. The daily learning activity chart uses the last 30 calendar days of playlist-wide activity. Recorded daily activity has no per-video breakdown. Charts use Recharts with keyboard navigation, non-animated series and expandable data tables. The calculator defers chart loading until the analytics panel is opened.
- Publication dates come from available public timestamps, grouped by UTC year. View statistics count distinct videos with reported counts and retain exact decimal values. The top-10 chart uses rounded plot values and lists the reported counts. Unknown durations, dates and views are shown as unavailable when there is no data. Known totals with missing entries are labeled and accompanied by coverage counts.
- Open **Compare** to add up to eight playlists by URL or ID, add the current YouTube playlist, or use the sample. Each playlist uses its saved selection and per-video speed overrides where available. The workspace uses the calculator's playback speed by default and offers a shared alternate speed. Its values describe the selections and available metadata.
- The combined calculator follows playlist addition order and preserves each source playlist’s original entry order. Shared videos match known YouTube video IDs across distinct playlists. Excluding duplicates retains all occurrences in the first added playlist that contains each matched ID and skips matching entries in later playlists. Within-playlist repeats and entries without a video ID keep their identities. Individual comparisons use each playlist’s selection independently.
- Comparison study-day estimates use the planner’s daily budget and eligible days. The printable combined schedule uses the full planner settings, including deadline mode if selected. It splits videos across days using the existing scheduler. When selected durations are missing, an explicit option can schedule only the timed entries. Comparison entries stay in the current tab across navigation and reset on reload. No new comparison data is written to local storage or backups.
- Adding the current playlist uses its loaded data. Other comparison lookups can reuse up to six recent ten-minute in-memory results from the normal calculator and history lookup flow. Removing an entry, changing speed or toggling duplicate inclusion needs no API request. Full metadata stays in memory. History’s refresh behavior and expiring local previews are unchanged.

## Phase 7 productivity, collections and exports

- The calculator divides selected source duration by available watching time to find one required playback speed. It flags speeds above the user's maximum. A selection with missing durations needs those entries resolved or deselected first.
- Use **Add selection to a collection** to build an ordered list across playlists. Return to the calculator to change the source selection. Adding videos skips repeated video IDs and previously added occurrences and reports the duplicate count. Keyboard-accessible Move up and Move down controls change the order. Each collection has its own speed and completion checkboxes. **Schedule unfinished videos** uses the saved planner settings and collection order.
- Collections store bookmarks locally. Titles and durations come from the current playlist, sample or cached lookup. Unavailable entries stay visible. A complete schedule requires known durations for every unfinished entry.
- Open a video's **Progress** controls for notes, timestamp bookmarks and the optional YouTube player. The player loads on request and offers rates reported by YouTube. It resumes from a saved source timestamp, checkpoints during playback, records pauses and marks ended videos complete. Embedding depends on YouTube availability and publisher settings. An external watch link is available.
- Pomodoro and learning session clocks derive elapsed time from saved timestamps. Focus and break intervals cycle across inactive-tab periods. Alt+P and Alt+S toggle the timers while a timer control has focus. Timer state is local to the browser origin, separate from history backups.
- The calculator exports selected video details, copies a duration or summary, and prints a selection report. Calculator and comparison links encode playlist IDs, speeds, supported occurrence selections and overrides in a validated URL fragment. Comparison links also preserve order and duplicate policy. The link limit is 16,000 characters. Personal notes, progress and credentials are excluded.
- Planner, comparison and collection schedules export segment-level CSV or one all-day ICS event per study date. Reimporting a newly exported calendar file can create additional events. CSV text cells escape formula prefixes. Browser print supports saving a report as PDF.
- History's validated version 1 JSON backup now includes collections, notes and timestamp bookmarks. Earlier backups load with empty collections. A backup contains personal learning data. Metadata previews and credentials are excluded.
- The optional AI guide requires server-side `PLAYLISTIQ_AI_ENABLED=true`, `OPENAI_API_KEY` and a `PLAYLISTIQ_AI_MODEL` with access to the JSON-capable Chat Completions API. The server checks model access. **Generate guide** accepts up to 12,000 characters of user-entered transcript and can include built-in sample titles. The final review excluded live YouTube titles from AI input. Each suggestion must include an excerpt present in the submitted material. A matching excerpt does not establish the accuracy of a recommendation.

## Set up live lookup

1. In Google Cloud, enable YouTube Data API v3 for your project, create a server API key and restrict the key to YouTube Data API v3. Apply a server IP restriction when your deployment has stable outbound IPs.
2. In PowerShell, from yt_length, run `Copy-Item .env.example .env.local` on first setup. Edit the file locally and set `YOUTUBE_API_KEY`. Set `PLAYLISTIQ_CONTACT_EMAIL` to the operator's privacy contact before public deployment.
3. Use `npm ci` for a fresh checkout or the installed dependencies in this workspace. Start with `npm run dev`. Restart the server after changing the key. On Vercel, configure the server environment variables for the intended deployment and redeploy.
4. Submit a public playlist link or ID on the homepage. A successful lookup displays YouTube attribution, links and actual entries. Use the example control to switch back to the labeled demo.

The key is read in the Node route and sent to Google in a request header. The client receives normalized metadata and sanitized errors. Git ignores .env.local and includes the blank .env.example. Never use a NEXT_PUBLIC_ prefix for the key.

## Architecture

| Location | Responsibility |
| --- | --- |
| src/services/playlist.ts | Shared Zod parser for direct IDs, playlist, watch, short links and YouTube Music URLs. Extracts a single playlist ID and ignores unrelated query parameters. |
| src/app/api/playlist/route.ts | Dynamic Node GET handler at /api/playlist?input=… with validation, normalized JSON, typed HTTP failures and private/no-store response headers. The form sends the normalized ID only. |
| src/server/youtube/lookup.ts | Reads playlists.list metadata, follows playlistItems.list page tokens with 50 items per page, then requests videos.list with up to 50 distinct IDs per batch and up to three batches concurrently. Uses field masks, fixed Google endpoints, an eight-second request timeout and a 48-second lookup deadline. |
| src/server/youtube/resources.ts | Validates upstream fields, reconstructs playlist positions, preserves repeated video occurrences and identifies unavailable entries. Playlist item ID is the row key. |
| src/server/youtube/store.ts | Per-instance memory cache with ten-minute expiry, 128-entry and 16 MiB bounds, and in-flight deduplication by playlist ID. Successful normalized payloads over 4 MiB return an explicit size error. |
| src/lib/iso-duration.ts and src/lib/duration.ts | Parses YouTube ISO day/time durations while retaining fractional seconds. Computes statistics and cumulative adjusted times for selected entries with known durations. Rounds only in display formatters. |
| src/components/calculator | Renders live or demo results, source links, availability counts, dates, view counts, loading skeletons, retry and empty states. Changing input, loading a sample or clearing results cancels stale client requests. |
| src/lib/playback.ts and src/lib/video-selection.ts | Validates custom playback speeds and implements pure selection, range, filtering and sorting operations. |
| src/lib/study-plan.ts | Pure civil-date and scheduling functions, validated configuration, segment boundaries, daily budgets and deadline feasibility. |
| src/components/planner and src/app/planner | Shared calculator selection, planner configuration, calendar, chart, daily details and printable schedule. |
| src/lib/progress-store.ts and src/lib/progress.ts | Versioned local history and backup validation, preview expiration, per-item progress, resume selection and daily activity. |
| src/components/history and src/app/history | History cards, reopen and refresh, membership edits and JSON backup controls. |
| src/lib/playlist-analytics.ts | Duration ranges, publication dates and view summaries, comparison, shared video IDs and combined playback calculations. |
| src/components/analytics, src/components/compare and src/app/compare | Responsive analytics charts, accessible data tables, multiple playlist calculator and side-by-side comparison. |
| tests | Mocked upstream integration, normalization, cache and rate behavior, plus calculator, selection, progress, scheduling and analytics regressions. |

A cold nonempty lookup uses one metadata request, one request per item page and one per group of 50 unique video IDs. An empty playlist takes one call. Concurrent requests for the same ID share work. Cached hits avoid upstream calls. A process permits four concurrent cold lookups, 24 new lookups per minute overall and eight per client bucket. Vercel supplies the platform client header. Other hosts share a single bucket. Quota exhaustion activates a one-minute circuit breaker. Transient failures can be retried. History stores only the limited, expiring local preview described above. Full YouTube metadata is held in server and tab memory.

## Data semantics

- Total video count comes from playlist metadata. The ordered rows are the entries actually returned. If the counts differ, both are displayed. YouTube can hide entries or a playlist can change mid-fetch.
- Video IDs identify content. Playlist item IDs identify occurrences. Each repeated video contributes once per listed occurrence.
- Missing video details, private/deleted entries, current or upcoming broadcasts, processing uploads and missing durations do not contribute to estimates. Unknown durations are null. Average duration uses only the timed entries. If none have a known duration, the interface shows it as unavailable.
- Dates use YouTube's public publication timestamp. The original upload time can differ and the public API may not expose it. View counts remain decimal strings to preserve precision.
- The calculator shows user-specific viewing and study estimates. The source channel, playlist and videos link back to YouTube. Thumbnail requests go directly to Google's image hosts.

## Verification and limitations

- Phase 7 passed ESLint, strict TypeScript, all 150 automated tests and the production build. A separate DOM interaction check exercised clipboard and CSV/ICS controls, collection creation and ordering, duplicate prevention, unfinished schedules, timers, notes, timestamps and a simulated player pause. The production sample calculator and collection page rendered. Compiled routes returned the expected missing-credential response and disabled AI status without keys.
- Player events and AI responses were tested with fixtures. Live third-party playback, authenticated AI generation and visual inspection of printed PDFs remain unverified.

- Phase 6 passed ESLint, strict TypeScript, all 139 tests and the production build. The ten new tests cover duration range boundaries, missing metadata, exact views, sampled cumulative time, saved overrides, recent lookup reuse, duplicate handling, combined viewing time and study order.
- The built calculator rendered the key-free demo and exposed the analytics control. The built comparison route rendered its playlist entry and sample controls. The compiled API returned `503 credentials` with no YouTube key and handled two mocked playlists with a shared video and a cached repeat. The build emitted separate lazy chart chunks and CSS for desktop, mobile and dark mode. The browser could not connect to either local dev port, so visual desktop and mobile checks and live YouTube comparisons remain unverified.

- Phase 5 passed ESLint, strict TypeScript, all 129 tests and the production build. The 11 progress and persistence tests cover duplicate occurrences, actual remaining duration and overrides, partial source offsets after rescheduling, activity streaks, legacy preferences, preview expiry, corrupt storage and JSON validation.
- Chrome exercised the production server with two mocked YouTube playlists that shared video IDs. Reload, resume links, watch filtering, remaining-content plans, daily targets, search, favorites, rename, refresh, delete, progress reset, JSON download and restore, corrupted storage recovery, simulated quota failure and widths from 320 to 1,260 pixels passed.

- Phase 4 passed ESLint, strict TypeScript, all 118 unit tests and the production build. The 23 planner tests include 100 hours at two hours per weekday, deadline feasibility, learning activities, breaks, duplicate occurrences, missing and zero durations, 2,200 mixed-speed entries and a single fractional-speed video spanning 1,625 sessions.
- Chrome exercised the production server with the demo playlist. Calculator range and speed overrides carried into the planner. Empty selection recovery, impossible-deadline feedback, saved preferences after reload, calendar navigation, multi-month print expansion and widths from 320 to 1,440 pixels passed. No playlist lookup was issued. Desktop and mobile screenshots were also inspected.
- Phase 3 passed lint, strict TypeScript checks, 95 automated tests and the production build. The tests include a 10,000-entry precision check, duplicate video selection, range gaps, duration filters and all sort options.
- Chrome exercised the built interface at widths of 320–1440 pixels with an 84-entry fixture. Selecting positions 25–60 produced 36 selected entries. Selection, custom speeds, overrides, format changes, filtering, sorting and paging made no additional playlist API requests.
- A direct authenticated Phase 3 route check returned all 84 entries of the CampusX playlist with original position 25 on its 25th entry. The browser interaction check used a fixture after the live browser attempt timed out.

- Windows production build, linting, strict TypeScript checks and 53 automated tests. The tests cover multiple pages, batch boundaries, repeated IDs, missing metadata, zero durations, live streams, timeout and API failures, deduplication, cache expiry and request limits.
- Chrome verification used production HTML, JavaScript and the compiled route with mocked Google responses. Desktop and mobile layouts, retry, demo recovery, theme, speed changes and exclusions were exercised. The sandbox denied loopback TCP, so the browser harness served built assets and invoked the route in-process.
- Authenticated live smoke testing passed on December 4, 2026. Next loaded YOUTUBE_API_KEY from .env.local. The compiled API route retrieved CampusX’s “100 Days of Deep Learning” playlist across multiple pages with HTTP 200, 84 reported and returned entries, 84 known durations, zero excluded entries and 187,939 total seconds (52h 12m 19s). An inaccessible test playlist returned HTTP 404 with the sanitized missing error. Git still ignores .env.local.
- Private/account-only playlists require authorization outside the scope of this release. Some personalized mixes and Music playlists cannot be retrieved with a public API key. Availability reflects what the API returns and may differ by viewer or region.
- Cache, circuit breaker and rate limits are local to a running server instance. Multiple instances have independent budgets. Serverless cold starts discard cached results. Large or slow playlists can exceed the deadline or payload allowance and return a visible error.
- The existing Phase 1 package installation was reused. Missing Next SWC platform entries were restored to the lockfile from cached official npm metadata. A clean Linux/Vercel install remains unverified.

## Final production review

- Replaced the reserved About and FAQ routes. Each page has its own search and sharing metadata. The production origin controls canonical URLs, the sitemap, robots directives and a branded social image. Local configurations without an origin and Vercel previews discourage indexing. History and Collections stay out of the sitemap.
- Found a Google API credential in the shareable environment template and removed it. Rotate it at Google Cloud, update the server environment and review quota usage before release. The source audit found only two inline scripts, both built from developer-controlled content. Added response headers for MIME sniffing, referring origins, framing, objects and base URLs. The example and ignored local configuration are separate.
- Overlapping API pages now count each playlist occurrence once. Legitimate repeats with different item IDs are preserved. Reserved object names are rejected as lookup IDs. An invalid partial progress update preserves the prior resume point. CSV exports also protect full-width formula prefixes.
- The calculator generates the full report list for print only. Memoization keeps unrelated note edits from recalculating the entire study schedule. Reopening History can reuse a recent lookup. Refresh still goes through the server cache. Mobile results put the playlist overview before the secondary productivity tools.
- The optional AI module uses user-provided transcripts for live playlists. The built-in sample may supply its own titles. User study estimates remain distinct from source YouTube metrics. Reference: [YouTube developer policy guide](https://developers.google.com/youtube/terms/developer-policies-guide).
- Restored missing platform packages in the lockfile using npm registry integrity metadata. Updated Zod within major version 4. The isolated browser suite uses Playwright and is excluded from production dependencies. Setup, architecture, configuration and Vercel deployment steps are in README.md.

### Final verification

| Check | Result |
| --- | --- |
| Clean install | Windows `npm ci` installed 424 packages from integrity-checked cached tarballs using the final root manifest and lockfile. A clean Linux/Vercel installation remains unverified. |
| Lint, strict TypeScript and unit tests | All passed, including 159 tests across nine files. Regressions cover overlapping pages, reserved object names, invalid progress and canonical/indexing behavior. |
| Production build | All 14 static outputs generated, alongside two dynamic API routes. The calculator's reported first-load JavaScript was 172 kB, up from 163 kB in Phase 7. The full print report is absent from the normal DOM. |
| Playwright and layouts | Seven workflows passed using installed Chrome, production assets and controlled API fixtures. Widths of 320, 768 and 1,440 pixels covered keyboard entry, theme persistence, navigation and analytics. Additional flows covered invalid lookup, sample recovery, selection and speed persistence, deadlines, export, print-mode rendering, collections, history, timers, comparison and player pause/resume. Browser-to-localhost HTTP was unavailable. |
| Security and SEO checks | Configured key values were absent from built client chunks and rendered pages. All eight content routes emitted descriptions and social tags. The blank-origin build produced a non-indexing robots file and empty sitemap. The npm advisory endpoint was unreachable. No clean vulnerability result is claimed. |

### Release gates

1. Rotate the exposed key and configure the operator privacy contact and canonical origin.
2. Run a fresh npm advisory audit with registry access, including the separate browser-test package. The audit endpoint could not be reached from this workspace. Existing limits apply per server instance and should be considered when setting provider quotas.
3. Verify a live multi-page lookup, actual player availability and restrictions, canonical/card URLs and HTTP responses on an authorized preview. The current sandbox returned a sanitized network error for live Google lookup and a credentials error with the key removed. Confirm a real AI response only if enabling that module.
4. No public deployment or external infrastructure changes were made. Release approval remains with the owner.

## References

- [YouTube Data API methods](https://developers.google.com/youtube/v3/docs)
- [YouTube API developer policies](https://developers.google.com/youtube/terms/developer-policies)
- [YouTube policy guidance](https://developers.google.com/youtube/terms/developer-policies-guide)
