# PlaylistIQ

PlaylistIQ is a YouTube playlist length calculator and study planner. Paste a public or accessible unlisted playlist URL, or try the built-in Python sample. Select videos, choose playback speeds and see how much time to set aside for watching and studying.

## Run locally in Windows PowerShell

Use Node.js 24 LTS and npm. The automated checks also ran on Node.js 26.13.

```powershell
npm.cmd ci
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run dev -- --hostname 127.0.0.1 --port 3276
```

Open [PlaylistIQ locally](http://127.0.0.1:3276). Keep the terminal open. Use the same hostname and port to retain access to this browser's learning history. Restart the server after editing environment variables.

## Environment

| Variable | When to set it |
| --- | --- |
| `YOUTUBE_API_KEY` | Required for live lookups. Enable YouTube Data API v3 in Google Cloud and restrict the replacement server key to that API. The sample works without it. |
| `PLAYLISTIQ_SITE_URL` | Set to the actual public HTTPS origin before a production build. It supplies canonical URLs, sitemap entries and social card URLs. An unset origin disables indexing. Vercel previews request no indexing. |
| `PLAYLISTIQ_CONTACT_EMAIL` | Set to the operator's monitored privacy address before public release. |
| `PLAYLISTIQ_AI_ENABLED` | Defaults to false. Set to true only to enable the optional learning guide. |
| `OPENAI_API_KEY`, `PLAYLISTIQ_AI_MODEL` | Required only for AI. Use a server key and an accessible chat model supporting JSON output. Provider usage may incur charges. |

Store local credentials in the ignored `.env.local`. Use Vercel's environment settings for hosting. Keep credentials out of public or client-prefixed variables. Rotate the key formerly present in the example file before enabling public lookups.

## Workflows and architecture

| Area | Implementation |
| --- | --- |
| Calculator | Next.js App Router serves a sample with the initial page. A Node API validates live IDs, fetches metadata, paginates playlist items and batches distinct video IDs. The client receives normalized records. |
| Planner and analytics | Pure TypeScript calculates actual viewing seconds, per-entry speeds, remaining progress, deadlines and ordered split sessions. Chart panels include data tables. |
| Comparison and collections | Compare up to eight sources, inspect duplicates and plan combined workloads. Collections keep ordered bookmarks and local completion states. |
| History and productivity | A validated local schema stores user progress, preferences, notes and collection bookmarks. Browser timers use timestamps. Embedded playback loads on request. |
| Exports | Share links contain playback and selection settings. CSV and calendar files export locally. Use browser print for PDF and History for validated JSON backups. |

## Test and build

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd install --prefix e2e
Push-Location e2e
npx.cmd playwright install chromium
Pop-Location
npm.cmd run test:e2e
npm.cmd audit
```

The Playwright suite uses the actual production HTML, CSS, React chunks and route payloads with deterministic playlist API fixtures. By default, it routes these assets directly into Chromium. To exercise the HTTP server, start `npm.cmd run start -- --hostname 127.0.0.1 --port 3276` after building, set `$env:PLAYLISTIQ_TEST_URL = 'http://127.0.0.1:3276'` in the test terminal and rerun the suite. Installed Google Chrome can be selected with `$env:PLAYLISTIQ_BROWSER_CHANNEL = 'chrome'`. Unit tests independently exercise server pagination, error handling and rate limits.

## Vercel deployment

1. Resolve the release checks in PROJECT_STATUS.md, including key rotation and a fresh dependency advisory scan.
2. Import the repository into Vercel with the app directory as the root. Select Next.js and Node.js 24.x. The repository supplies the install and build commands in `vercel.json`.
3. Enter production environment values from the table. Use separate development credentials for previews that need live API access. Rebuild after changing the canonical origin.
4. On an authorized preview, check a public multi-page playlist, an unavailable playlist, an allowed embed, a restricted embed, and a PDF export. If AI is enabled, generate a guide from a permitted transcript.
5. Verify the intended origin in page source, social images and sitemap on the production configuration. Promote only after the owner authorizes deployment.

The server cache and rate limits apply per running instance. Preview, production and local browser storage are separate. Google documents how to present API metrics and handle retention in its [developer policies](https://developers.google.com/youtube/terms/developer-policies) and [policy guide](https://developers.google.com/youtube/terms/developer-policies-guide).
