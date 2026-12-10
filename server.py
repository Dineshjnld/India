"""IndiaMonitor single-instance community board and event stream."""
import asyncio
import json
import os
import sqlite3
import time
from contextlib import suppress
from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from aiohttp import ClientSession, ClientTimeout, web

ROOT = Path(__file__).resolve().parent
db = sqlite3.connect(os.getenv("INDIAMONITOR_DB", str(ROOT / "india.sqlite3")))
db.row_factory = sqlite3.Row
db.executescript("""
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS projects (
 id INTEGER PRIMARY KEY, request_id TEXT UNIQUE, title TEXT, region TEXT,
 skills TEXT, goal TEXT, task TEXT, author TEXT);
CREATE TABLE IF NOT EXISTS notes (
 id INTEGER PRIMARY KEY, request_id TEXT UNIQUE, project INTEGER REFERENCES projects(id),
 author TEXT, body TEXT);
""")
with db:
    for index, brief in enumerate(json.loads((ROOT / "briefs.json").read_text())):
        db.execute("""INSERT OR IGNORE INTO projects(request_id,title,region,skills,goal,task)
                   VALUES(:key,:title,:region,:skills,:goal,:task)""", dict(brief, key=f"starter-{index}"))

listeners = set()
feeds = {name: {"items": [], "status": "Checking source", "checked": None}
         for name in ("news", "contests", "hackathons")}


def snapshot():
    projects = {row["id"]: dict(row, notes=[]) for row in db.execute(
        "SELECT id,title,region,skills,goal,task,author FROM projects ORDER BY id DESC")}
    for row in db.execute("SELECT project,author,body FROM notes ORDER BY id"):
        projects[row["project"]]["notes"].append(dict(row))
    return {"projects": list(projects.values()), **feeds}


def notify():
    for listener in listeners:
        listener.set()


async def stream(request):
    response = web.StreamResponse(headers={"Content-Type": "text/event-stream",
                                            "Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
    await response.prepare(request)
    signal = asyncio.Event()
    listeners.add(signal)
    signal.set()
    try:
        while True:
            try:
                await asyncio.wait_for(signal.wait(), 15)
                signal.clear()
                data = "data: " + json.dumps(snapshot()) + "\n\n"
            except TimeoutError:
                data = ": heartbeat\n\n"
            await response.write(data.encode())
    except ConnectionError:
        pass
    finally:
        listeners.discard(signal)
    return response


def required(data, name, limit):
    value = data.get(name)
    if not isinstance(value, str) or not 0 < len(value.strip()) <= limit:
        raise web.HTTPBadRequest(text=f"Enter a valid {name} (up to {limit} characters).")
    return value.strip()


async def publish(request):
    if request.content_type != "application/json":
        raise web.HTTPUnsupportedMediaType()
    try:
        data = await request.json()
        if not isinstance(data, dict):
            raise ValueError()
        key = str(UUID(str(data.get("requestId"))))
    except (ValueError, UnicodeError):
        raise web.HTTPBadRequest(text="Invalid submission.")
    author = required(data, "author", 80)
    body = required(data, "body", 3000)
    with db:
        if project := request.match_info.get("project"):
            if not db.execute("SELECT id FROM projects WHERE id=?", (project,)).fetchone():
                raise web.HTTPNotFound(text="Project unavailable.")
            db.execute("INSERT OR IGNORE INTO notes(request_id,project,author,body) VALUES(?,?,?,?)",
                       (key, project, author, body))
        else:
            title = required(data, "title", 150)
            skills = required(data, "skills", 180)
            task = required(data, "task", 500)
            region = required(data, "region", 40)
            if region not in ("India-wide", "Andhra Pradesh"):
                raise web.HTTPBadRequest(text="Choose a listed region.")
            db.execute("""INSERT OR IGNORE INTO projects(request_id,title,skills,task,region,author,goal)
                       VALUES(?,?,?,?,?,?,?)""", (key, title, skills, task, region, author, body))
    notify()
    return web.json_response({"saved": True})


async def fetch(session, url):
    async with session.get(url) as response:
        response.raise_for_status()
        return await response.json(content_type=None)


async def news(session):
    base = "https://hacker-news.firebaseio.com/v0/"
    ids = await fetch(session, base + "topstories.json")
    stories = await asyncio.gather(*(fetch(session, f"{base}item/{i}.json") for i in ids[:5]))
    return [{"source": f"Hacker News · {s['score']} points", "title": s["title"],
             "url": f"https://news.ycombinator.com/item?id={int(s['id'])}"} for s in stories if s]


async def contests(session):
    data = await fetch(session, "https://codeforces.com/api/contest.list?gym=false")
    upcoming = sorted((c for c in data["result"] if c["phase"] == "BEFORE"
                       and c["startTimeSeconds"] > time.time()), key=lambda c: c["startTimeSeconds"])
    return [{"source": "Codeforces · " + datetime.fromtimestamp(c["startTimeSeconds"], timezone.utc)
             .strftime("%d %b %Y %H:%M UTC"), "title": c["name"],
             "url": f"https://codeforces.com/contests/{int(c['id'])}"} for c in upcoming[:5]]


async def hackathons(session):
    data = await fetch(session, "https://devpost.com/api/hackathons?search=India&status%5B%5D=open")
    return [{"source": "Devpost · " + h["submission_period_dates"], "title": h["title"],
             "url": h["url"]} for h in data["hackathons"]
            if h["open_state"] == "open" and h["url"].startswith("https://")][:5]


async def poll(session, name, loader, interval):
    while True:
        feed = feeds[name]
        try:
            feed["items"] = await loader(session)
            feed["checked"] = int(time.time())
            feed["status"] = "Source checked" if feed["items"] else "No upcoming listings in source"
        except Exception as exc:
            print(f"{name} refresh failed: {type(exc).__name__}", flush=True)
            feed["status"] = "Source unavailable" + (" · last successful update" if feed["checked"] else "")
        notify()
        await asyncio.sleep(interval)


async def lifecycle(app):
    async with ClientSession(trust_env=True, timeout=ClientTimeout(total=14)) as session:
        tasks = [asyncio.create_task(poll(session, "news", news, 60)),
                 asyncio.create_task(poll(session, "hackathons", hackathons, 300)),
                 asyncio.create_task(poll(session, "contests", contests, 300))]
        yield
        for task in tasks:
            task.cancel()
        for task in tasks:
            with suppress(asyncio.CancelledError):
                await task


async def asset(request):
    name = request.match_info.get("name") or "index.html"
    if name not in {
        "index.html", "compass.svg", "style.css", "site.js", "site-actions.js",
        "app.js", "public.js", "desk-ui.js", "desks.css", "tech-desk.js", "tech-desk.json",
        "atlas.js", "atlas.css", "scout.js", "map.css", "hackathon-map.json",
        "basemap.json", "india-outline.json", "regional-map.json", "map-places.json", "map-rivers.json",
    }:
        raise web.HTTPNotFound()
    return web.FileResponse(ROOT / "web" / name)


app = web.Application(client_max_size=32 * 1024)
app.cleanup_ctx.append(lifecycle)
app.router.add_get("/api/events", stream)
app.router.add_post("/api/projects", publish)
app.router.add_post(r"/api/projects/{project:\d+}/notes", publish)
app.router.add_get("/", asset)
app.router.add_static("/vendor/", ROOT / "web" / "vendor")
app.router.add_get("/{name}", asset)
if __name__ == "__main__":
    web.run_app(app, port=int(os.getenv("PORT", "3000")), handler_cancellation=True)
