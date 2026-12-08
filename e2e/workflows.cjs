const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");

// With no test deployment, exercise the actual compiled pages and chunks in Chromium.
const deployed = process.env.PLAYLISTIQ_TEST_URL;
const origin = deployed || "https://playlistiq.test";
const root = path.resolve(__dirname, "..");
const localTypes = {".html":"text/html", ".rsc":"text/x-component", ".js":"application/javascript", ".css":"text/css", ".svg":"image/svg+xml", ".png":"image/png"};
let browser;
before(async () => { browser = await chromium.launch({channel:process.env.PLAYLISTIQ_BROWSER_CHANNEL || undefined}); });
after(async () => { await browser?.close(); });

async function scenario(width, run) {
  const context = await browser.newContext({viewport:{width,height:900},colorScheme:"light",reducedMotion:"reduce"});
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror",error => errors.push(error.message));
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/playlist") {
      const id = url.searchParams.get("input");
      return route.fulfill({json:{playlist:{source:"youtube",id,title:id,creator:"Test channel",description:"",totalVideoCount:1,
        videos:[{id:"itemOne",title:"Intro",videoId:"sameVideoId",durationSeconds:120,position:1,availability:"available"}]}}});
    }
    if (deployed) return route.continue();
    if (url.pathname === "/api/learning-guide") return route.fulfill({json:{enabled:false}});
    const p = url.pathname;
    let file;
    if (p.startsWith("/_next/static/")) file = path.join(root,".next",p.slice(7));
    else if (p === "/icon.svg") file = path.join(root,"src/app/icon.svg");
    else if (p === "/social-card.png") file = path.join(root,"public",p);
    else if (/^\/(?:planner|compare|history|collections|about|faq|privacy)?$/.test(p))
      file = path.join(root,".next/server/app",(p.slice(1) || "index") + (route.request().headers().rsc ? ".rsc" : ".html"));
    if (!file || !file.startsWith(root+path.sep)) return route.fulfill({status:404,body:""});
    return route.fulfill({body:await fs.readFile(file),contentType:localTypes[path.extname(file)]});
  });
  try { await run(page); assert.deepEqual(errors,[]); } finally { await context.close(); }
}
for (const width of [320,768,1440]) test("Navigation, theme, chart and page width at "+width+"px", () => scenario(width,async page => {
  await page.goto(origin);
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").textContent(),"Skip to content");
  if (process.env.PLAYLISTIQ_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PLAYLISTIQ_SCREENSHOTS,"light-"+width+".png")});
  await page.getByRole("button",{name:"Switch to dark mode"}).click();
  await page.reload();
  await page.getByRole("button",{name:"Switch to light mode"}).waitFor();
  await page.getByText("Playlist analytics",{exact:true}).click();
  await page.getByText("Video duration distribution",{exact:true}).first().waitFor();
  if (process.env.PLAYLISTIQ_SCREENSHOTS) await page.screenshot({path:path.join(process.env.PLAYLISTIQ_SCREENSHOTS,"dark-"+width+".png")});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole("link",{name:"FAQ",exact:true}).click();
  await page.getByRole("heading",{name:"Frequently asked questions"}).waitFor();
}));
test("Invalid input, sample recovery, selection, progress and exports", () => scenario(1280,async page => {
  await page.goto(origin);
  await page.getByLabel("Playlist URL",{exact:true}).fill("invalid");
  await page.getByRole("button",{name:"Calculate",exact:true}).click();
  await page.getByRole("alert").first().waitFor();
  await page.getByRole("button",{name:"Load example playlist"}).click();
  await page.getByRole("button",{name:"Deselect all"}).click();
  const first = page.getByRole("checkbox",{name:/^Select video 1:/});
  await first.check();
  await page.getByLabel("Playback speed for video 1",{exact:true}).fill("2");
  await page.getByLabel("Playback speed for video 1",{exact:true}).press("Tab");
  await page.locator(".watch-controls summary").first().click();
  await page.getByRole("button",{name:"Mark watched",exact:true}).first().click();
  await page.reload();
  await page.locator(".watch-controls summary").filter({hasText:/^Watched/}).first().waitFor();
  assert.equal(await first.isChecked(),true);
  assert.equal(await page.getByRole("checkbox",{name:/^Select video 2:/}).isChecked(),false);
  assert.equal(await page.getByLabel("Playback speed for video 1",{exact:true}).inputValue(),"2");
  assert.equal(await page.locator(".selection-print li").count(),0);
  await page.evaluate(()=>window.dispatchEvent(new Event("beforeprint")));
  assert.equal(await page.locator(".selection-print li").count(),1);
  await page.emulateMedia({media:"print"});
  await page.locator(".selection-print").waitFor();
  await page.emulateMedia({media:"screen"});
  await page.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
  const download = page.waitForEvent("download");
  await page.getByRole("button",{name:"Video CSV",exact:true}).click();
  assert.equal((await download).suggestedFilename(),"selected-videos.csv");
  await page.getByRole("link",{name:"Plan this selection"}).click();
  await page.getByRole("button",{name:"Calendar ICS"}).waitFor();
  await page.getByLabel("Finish by date").check();
  await page.getByLabel("Study start date").fill("2027-01-04");
  await page.getByLabel("Target completion date").fill("2027-01-04");
  await page.getByLabel("Hours",{exact:true}).fill("0");
  await page.getByLabel("Minutes",{exact:true}).fill("1");
  await page.getByRole("button",{name:"Regenerate schedule"}).click();
  await page.getByRole("heading",{name:"Earliest feasible schedule"}).waitFor();
}));
test("Collections, remaining schedule, history and learning timer", () => scenario(768,async page => {
  await page.goto(origin);
  await page.getByRole("button",{name:"Python for Data Science"}).click();
  await page.getByRole("button",{name:"Start / resume session"}).click();
  await page.reload();
  await page.getByRole("button",{name:"Pause session"}).click();
  await page.getByRole("link",{name:"Collections",exact:true}).click();
  await page.getByLabel("New collection name").fill("Exam prep");
  await page.getByRole("button",{name:"Create collection"}).click();
  await page.getByRole("button",{name:"Add 12 selected videos"}).click();
  await page.getByRole("button",{name:"Add 12 selected videos"}).click();
  await page.getByText(/Skipped 12 duplicates/).waitFor();
  await page.getByLabel("Completed",{exact:true}).first().check();
  await page.getByRole("button",{name:"Schedule unfinished videos"}).click();
  await page.getByRole("button",{name:"Schedule CSV"}).waitFor();
  await page.getByRole("link",{name:"History",exact:true}).click();
  await page.getByRole("button",{name:"Open",exact:true}).waitFor();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button",{name:"Export progress"}).click();
  const backup = JSON.parse(await fs.readFile(await (await downloading).path(),"utf8"));
  assert.equal(backup.collections[0].items.length,12);
  assert.equal(backup.collections[0].items[0].done,true);
  assert.equal(backup.previews,undefined);
  await page.getByLabel("Import progress").setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await page.getByText(/supported PlaylistIQ progress backup/).waitFor();
}));
test("A failed restored lookup retains its input for retry and the offline sample", () => scenario(768, async page => {
  const id = "PLfixtureFirst";
  await page.goto(origin);
  await page.getByLabel("Playlist URL",{exact:true}).fill(id);
  await page.getByRole("button",{name:"Calculate",exact:true}).click();
  await page.getByRole("heading",{name:id,exact:true}).waitFor();
  await page.reload();
  await page.getByRole("heading",{name:id,exact:true}).waitFor();
  await page.route("**/api/playlist?*", route => route.fulfill({status:503,json:{
    error:{code:"credentials",message:"Live lookup is unavailable because the server's YouTube API key is missing, invalid, or restricted."}
  }}));
  await page.getByRole("button",{name:"Calculate",exact:true}).click();
  await page.getByRole("button",{name:"Retry lookup"}).waitFor();
  assert.equal(await page.getByLabel("Playlist URL",{exact:true}).inputValue(),id);
  await page.getByRole("button",{name:"Retry lookup"}).click();
  await page.getByText(/YouTube API key is missing/).waitFor();
  await page.getByRole("button",{name:"Load example playlist"}).click();
  await page.getByRole("heading",{name:"Python for Data Science",exact:true}).waitFor();
}));
test("A 5,000-entry playlist pages and applies a speed override to the last occurrence", () => scenario(768, async page => {
  const id = "PLlargeFixture";
  const videos = Array.from({length:5000}, (_, i) => ({id:"row." + i + "=", title:"Lesson " + (i+1),
    position:i+1, videoId:"video" + (i%2500), durationSeconds:120, availability:"available"}));
  let lookups = 0;
  await page.route("**/api/playlist?*", route => {
    lookups++;
    return route.fulfill({json:{playlist:{source:"youtube",id,title:"Big course",creator:"Test",description:"",videos,totalVideoCount:5000}}});
  });
  await page.goto(origin);
  await page.getByLabel("Playlist URL",{exact:true}).fill(id);
  await page.getByRole("button",{name:"Calculate",exact:true}).click();
  await page.getByRole("heading",{name:"Big course"}).waitFor();
  assert.equal(await page.locator("ol.selectable-videos > li").count(),25);
  await page.getByLabel("Start video",{exact:true}).fill("4999");
  await page.getByLabel("End video",{exact:true}).fill("5000");
  await page.getByRole("button",{name:"Select range"}).click();
  await page.getByLabel("Search by title").fill("Lesson 5000");
  await page.getByLabel("Playback speed for video 5000",{exact:true}).fill("4");
  await page.getByLabel("Playback speed for video 5000",{exact:true}).press("Tab");
  await page.getByLabel("Duration format").selectOption("clock");
  assert.equal(await page.locator(".speed-summary > strong").textContent(),"00:01:50");
  assert.equal(lookups,1);
  await page.reload();
  await page.getByText("2 of 5000 selected",{exact:true}).waitFor();
  await page.getByLabel("Search by title").fill("Lesson 5000");
  assert.equal(await page.getByLabel("Playback speed for video 5000",{exact:true}).inputValue(),"4");
}));
test("Embedded player resumes and records permitted playback events", () => scenario(768,async page => {
  await page.addInitScript(() => {
    window.YT = {Player:class {
      constructor(host,options) {
        this.time = 41;
        window.playerSession = {options, instance:this};
        queueMicrotask(()=>options.events.onReady({target:this}));
      }
      getCurrentTime() { return this.time; }
      getPlaybackRate() { return 1; }
      getAvailablePlaybackRates() { return [1,1.5]; }
      destroy() {}
    }};
  });
  await page.goto(origin);
  await page.getByLabel("Playlist URL",{exact:true}).fill("PLfixtureFirst");
  await page.getByRole("button",{name:"Calculate",exact:true}).click();
  await page.locator(".watch-controls summary").first().click();
  await page.getByText("Notes, timestamps and player",{exact:true}).click();
  await page.getByRole("button",{name:"Play from 0:00"}).click();
  await page.getByLabel("Player speed").waitFor();
  assert.deepEqual(await page.getByLabel("Player speed").locator("option").evaluateAll(options=>options.map(option=>option.value)),["1","1.5"]);
  await page.evaluate(()=>{const {options,instance} = window.playerSession;options.events.onStateChange({data:2,target:instance});});
  await page.getByText(/Saved at 0:41/).first().waitFor();
  await page.getByRole("button",{name:"Close player"}).click();
  await page.getByRole("button",{name:"Play from 0:41"}).click();
  await page.getByLabel("Player speed").waitFor();
  assert.equal(await page.evaluate(()=>window.playerSession.options.playerVars.start),41);
}));
test("Simultaneous history edits preserve the saved copy and the other tab's export", () => scenario(1024, async page => {
  await page.goto(origin);
  await page.getByRole("button",{name:"Python for Data Science"}).click();
  await page.getByRole("link",{name:"History",exact:true}).click();
  const favorite = page.getByRole("button",{name:/^Favorite /});
  await favorite.waitFor();
  const second = await page.context().newPage();
  await second.goto(origin + "/history");
  const secondFavorite = second.getByRole("button",{name:/^Favorite /});
  await secondFavorite.waitFor();
  // Hold the shared lock until both tabs have queued a save from the same revision.
  await page.evaluate(() => new Promise(ready => {
    navigator.locks.request("playlistiq.library", () => new Promise(release => {
      window.releaseTestLock = release;
      ready();
    }));
  }));
  await favorite.click();
  second.once("dialog", dialog => dialog.accept("My tab's title"));
  await second.getByRole("button",{name:"Rename",exact:true}).click();
  await page.evaluate(() => window.releaseTestLock());
  await second.getByText(/Another tab changed your history/).waitFor();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("playlistiq.library")));
  const entry = Object.values(stored.records)[0];
  assert.equal(entry.favorite,true);
  assert.equal(entry.name,undefined);
  const downloading = second.waitForEvent("download");
  await second.getByRole("button",{name:"Export progress"}).click();
  const backup = JSON.parse(await fs.readFile(await (await downloading).path(),"utf8"));
  assert.equal(backup.records[entry.id].name,"My tab's title");
  await second.close();
}));
test("Comparison detects shared video IDs across independent playlists", () => scenario(320,async page => {
  await page.goto(origin+"/compare");
  for (const id of ["PLfixtureFirst","PLfixtureSecond"]) {
    await page.getByLabel("YouTube playlist link or ID").fill(id);
    await page.getByRole("button",{name:"Add playlist",exact:true}).click();
    await page.getByRole("button",{name:"Remove "+id+" from comparison"}).waitFor();
  }
  const duplicates = page.getByRole("checkbox",{name:/Include videos shared/i});
  await duplicates.uncheck();
  assert.equal(await duplicates.isChecked(),false);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole("button",{name:"Remove PLfixtureFirst from comparison"}).click();
  assert.equal(await page.getByLabel("Playlists in added order").locator("li").count(),1);
}));
