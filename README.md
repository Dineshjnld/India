# IndiaMonitor

IndiaMonitor is a community opportunity atlas for India. Explore hackathons by city and format, browse technology listings and find a first task on the project board. The same frontend runs on a static host or with the Python collaboration service. The self-hosted edition supports posting and discussion without a GitHub account.

![Desktop atlas with city markers, the event directory and Atlas scout](docs/atlas-preview.png)

*Example desktop view using a December 2026 event snapshot.*

## Ask the atlas scout

Select **Ask scout** in the header or press `/` outside an input. The scout translates short English requests into visible filters or opens the relevant section. It runs in the browser and needs no model key. It does not submit applications, publish entries, or message organizers.

| Try a request | What happens |
| --- | --- |
| `Map Mumbai` | Searches the atlas and focuses matching mapped locations. |
| `Show online events ending this week` | Shows online events ending within the next seven days. |
| `Find Andhra Pradesh opportunities` | Finds local events and explains when online alternatives are shown. |
| `Find research on language` | Opens Research at the technology desk and searches for “language”. |
| `Find projects in Andhra Pradesh about Telugu` | Sets the region and keyword on the project board. |
| `Open the field guide` | Jumps to the contributor guides. |
| `Brief me` | Reports the national totals and links the earliest-ending event in the current view, when available. |
| `Clear filters` | Restores the national atlas. |

Use **Copy map link** to share the current atlas filters. Time windows refer to the event end time. Check the organizer’s listing for registration deadlines and eligibility.

## Run locally

Requires Python 3.11 or later.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python server.py
```

Open http://localhost:3000. Use PORT to change the listening port and INDIAMONITOR_DB to choose the SQLite file. Run a single service instance with a persistent volume. If using a reverse proxy, enable HTTPS and allow unbuffered event streams. GitHub Pages supports static files only and cannot host this backend.

## Live behavior

A committed project or contribution wakes every connected browser through Server-Sent Events. On reconnect the client receives a fresh snapshot. The same stream distributes server-side feed updates: Hacker News every 60 seconds, upcoming Codeforces contests and open hackathons matching an India search on Devpost every five minutes. Each panel shows its last successful check. Feed failures retain the last successful result in memory. External publications control eligibility, deadlines, and source freshness.

The board starts with three editorial briefs and supports search and region filters. Starter material, contributor guides, and official opportunity directories are curated. Contributors can propose improved briefs and learning resources via pull requests.

## Project context

[World Monitor](https://github.com/koala73/worldmonitor) inspired the regional overview. National counterparts include [Smart India Hackathon](https://www.sih.gov.in/) and [MyGov Innovate India](https://innovateindia.mygov.in/). In Andhra Pradesh, [APSCHE](https://apsche.ap.gov.in/) lists educational opportunities and hackathon announcements. [AP Police Innovation Hub](https://github.com/Dineshjnld/ap-innovate) describes an officer-focused innovation workflow.

The application uses Python, aiohttp, SQLite, native browser JavaScript and a public-domain [Natural Earth](https://www.naturalearthdata.com/) basemap. External feeds have their own terms. Display names are self-reported. This initial version has no accounts, moderation queue or posting quotas. Size and load characteristics suit a small shared pilot; each stream sends the full board on change.

## Public edition

[Visit IndiaMonitor](https://dineshjnld.github.io/indiamonitor/) or [join the founding project](https://github.com/Dineshjnld/India/issues/1). The public edition reads GitHub issues and technology news every two minutes while the tab is visible. Discussions and posting use GitHub accounts. Competition and hackathon links open the organizers’ calendars. The self-hosted service above supports immediate updates and direct submissions.

To produce a static site with its bundled snapshots, map assets, and starter briefs, use the build script. It enables the public board and preserves relative paths for hosting under a subdirectory.

```sh
python scripts/build_public.py
python -m http.server 8000 --directory dist
```

Open http://localhost:8000 to preview. Upload the contents of `dist/` to the existing static host when ready to publish. Building locally does not change the live site.

## Live hackathon atlas

The landing page pairs a zoomable Leaflet map with a source-linked list. Numbered pins group events by city centroid. Pick a pin to highlight its listings, or choose Locate on a card to zoom to the city. Online events and unresolved cities remain list entries. Location comes from organizer-supplied fields and the map indicates approximate city positions.

The Rust scout checks up to three pages of Unstop results, requires an open registration flag and a future event end time, deduplicates URLs, resolves known Indian cities and atomically publishes a snapshot. GitHub Actions schedules checks three times an hour. The dashboard fetches the latest snapshot every minute while visible, shows its timestamp, and excludes expired events. The Andhra Pradesh objective selects local opportunities first and switches to online alternatives when the filtered search finds none. This is a deterministic workflow. It does not register applicants or contact organizers.

Run the scout with stable Rust, Cargo and curl using `cargo run --locked --manifest-path tracker/Cargo.toml -- web/hackathon-map.json`. The map renders locally bundled public-domain Natural Earth country and state geometry. Leaflet (BSD-2-Clause), Leaflet.markercluster (MIT), and Barlow Semi Condensed (SIL Open Font License) are served locally with their license texts in web/vendor. The frontend requires no tile account, external font service, or API key. GitHub Pages hosts the public edition; GitHub, Unstop and Hacker News provide collaboration and listing data under their respective service terms.

## Frontend checks

Run `npm test` with Node.js 20 or newer for the scout command and filtering tests. No npm packages are needed. Run the browser checks with Chromium to exercise the self-hosted service and the public edition under a static subpath.

```sh
python -m pip install -r requirements.txt playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

The browser checks use a disposable SQLite database and controlled feed responses.
