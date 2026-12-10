"""Exercise both editions locally with Chromium and a disposable SQLite board.

    python -m pip install -r requirements.txt playwright
    python -m playwright install chromium
    python tests/browser_smoke.py

The static edition is deliberately hosted at a subpath like GitHub Pages.
All upstream services are stubbed. No accounts or live submissions are used.
"""

from contextlib import contextmanager, ExitStack
from datetime import datetime, timedelta, timezone
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def editions(temp):
    class QuietHandler(SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    public = temp / "india"
    subprocess.run([sys.executable, str(ROOT / "scripts" / "build_public.py"), str(public)], check=True)
    with ExitStack() as stack:
        static = stack.enter_context(ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temp)))
        Thread(target=static.serve_forever, daemon=True).start()
        stack.callback(static.shutdown)
        # The application is unchanged apart from disabling its external feed pollers.
        child = stack.enter_context(subprocess.Popen(
            [sys.executable, "-c", """
import socket, server
from aiohttp import web
server.app.cleanup_ctx.clear()
with socket.create_server(('127.0.0.1', 0)) as sock:
    print(sock.getsockname()[1], flush=True)
    web.run_app(server.app, sock=sock, print=None)
"""], cwd=ROOT, env={**os.environ, "INDIAMONITOR_DB": str(temp / "board.sqlite3")},
            stdout=subprocess.PIPE, text=True,
        ))
        stack.callback(child.terminate)
        port = int(child.stdout.readline())
        yield f"http://127.0.0.1:{port}/", f"http://127.0.0.1:{static.server_port}/india/"


def feed_routes(context):
    now = datetime.now(timezone.utc)
    def event(title, mode, days, city="", state="", point=None):
        return dict(title=title, mode=mode, host="Campus club", end=(now + timedelta(days=days)).isoformat(),
                    url="https://unstop.com/hackathons/" + title.lower().replace(" ", "-"),
                    city=city, state=state, point=point)
    atlas = dict(checked=now.isoformat(), source="Unstop", reviewed=5, events=[
        event("Mumbai makers", "offline", 3, "Mumbai", "Maharashtra", [19.08, 72.88]),
        event("Vizag builders", "hybrid", 15, "Visakhapatnam", "Andhra Pradesh", [17.69, 83.22]),
        event("Remote sprint", "online", 2), event("Remote summer", "online", 20),
        event("Expired online event", "online", -1),
    ])
    desk = {category: {"checked": now.isoformat(), "items": []} for category in
            ["Jobs", "Research", "Competitions", "Developer news"]}
    desk["Research"]["items"] = [
        dict(title="Language research", source="Hugging Face Daily Papers", meta="Research paper",
             url="https://huggingface.co/papers/2601.01234", date=now.isoformat(), detail="A test listing."),
        dict(title="Vision research", source="Hugging Face Daily Papers", meta="Research paper",
             url="https://huggingface.co/papers/2601.01235", date=now.isoformat(), detail="A second listing."),
    ]
    def route_request(route):
        url = urlsplit(route.request.url)
        if url.hostname == "127.0.0.1" and url.path.endswith("/hackathon-map.json"):
            return route.fulfill(json=atlas)
        if url.hostname == "127.0.0.1" and url.path.endswith("/tech-desk.json"):
            return route.fulfill(json=desk)
        if url.hostname == "127.0.0.1":
            return route.continue_()
        if url.hostname == "hacker-news.firebaseio.com":
            return route.fulfill(json=[])
        if url.hostname == "github.com" and url.path.endswith("/issues/new"):
            return route.fulfill(content_type="text/html", body="<title>New issue</title>")
        # The static edition must be usable if the remote snapshot is unavailable.
        return route.abort()
    context.route("**/*", route_request)


def command(page, prompt):
    field = page.locator("#scoutPrompt")
    field.fill(prompt)
    field.press("Enter")


def check_edition(browser, url, public):
    viewport = {"width": 390, "height": 844} if public else {"width": 1440, "height": 950}
    context = browser.new_context(viewport=viewport, reduced_motion="reduce")
    try:
        feed_routes(context)
        context.add_init_script("""Object.defineProperty(navigator, 'clipboard', {value: {
            writeText: async () => { throw new DOMException('Clipboard denied', 'NotAllowedError') }
        }})""")
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("response", lambda r: errors.append(f"{r.status} {r.url}") if r.url.startswith(url) and r.status >= 400 else None)
        page.goto(url, wait_until="domcontentloaded")
        expect(page.locator("#totalOpen")).to_have_text("4")
        expect(page.locator("#eventMap svg path").first).to_be_attached()
        expect(page.locator("#board details")).to_have_count(3)
        if public:
            expect(page.locator("#atlasTime")).to_have_attribute("data-state", "stale")
            expect(page.locator("#status")).to_contain_text("GitHub unavailable")
        for width in ([320, viewport["width"]] if public else [viewport["width"]]):
            page.set_viewport_size({**viewport, "width": width})
            page.evaluate("document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))")
            overflow = page.evaluate("""() => {
                if (document.documentElement.scrollWidth <= innerWidth + 1) return [];
                return [...document.querySelectorAll('body *')].filter(el =>
                    !el.closest('.leaflet-container') && el.getBoundingClientRect().right > innerWidth + 1
                ).slice(0, 10).map(el => el.tagName + '.' + el.getAttribute('class'));
            }""")
            assert page.locator("html").evaluate("(e) => e.scrollWidth <= window.innerWidth + 1"), f"Overflow at {width}px: {overflow}"
        page.keyboard.press("/")
        expect(page.locator("#scoutPrompt")).to_be_focused()

        command(page, "Compare Mumbai and Bengaluru")
        expect(page.locator("#scoutReply a").first).to_have_text("Mumbai · 1 listing")
        expect(page.locator("#scoutReply a").last).to_have_text("Bengaluru · 0 listings")
        command(page, "Map Mumbai")
        expect(page.locator("#eventList .event-card")).to_have_count(1)
        expect(page.locator("#eventList")).to_contain_text("Mumbai makers")
        expect(page.locator("#eventMap .leaflet-rivers-pane svg")).to_be_attached()
        page.locator("#searchMapArea").click()
        expect(page.locator("#scoutReport")).to_contain_text("selected map area")
        assert "area=" in page.url
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#scoutReport")).to_contain_text("selected map area")
        expect(page.locator("#eventList")).to_contain_text("Mumbai makers")
        page.locator("#atlasListView").click()
        expect(page.locator("#eventMap")).to_be_hidden()
        expect(page.locator("#eventList")).to_contain_text("Mumbai makers")
        page.locator("#clearMapArea").click()
        page.locator("#atlasMapView").click()
        expect(page.locator("#eventMap")).to_be_visible()
        command(page, "Brief me")
        expect(page.locator("#scoutReply a")).to_have_text("Mumbai makers")
        expect(page.locator("#scoutReply a")).to_have_attribute("href", "https://unstop.com/hackathons/mumbai-makers")
        page.locator("#eventList .event-card button").first.click()
        expect(page.locator("#citySheet")).to_be_visible()
        expect(page.locator("#cityName")).to_have_text("Mumbai")
        page.locator("#cityListings").click()
        expect(page.locator("#eventList .event-card.active a").first).to_be_focused()
        page.locator("#dismissCity").click()
        expect(page.locator("#citySheet")).to_be_hidden()

        command(page, "Show online events ending this week")
        expect(page.locator("#eventList .event-card")).to_have_count(1)
        expect(page.locator("#eventList")).to_contain_text("Remote sprint")
        page.locator("#shareMap").click()
        share_field = page.locator("#shareUrl")
        expect(share_field).to_be_focused()
        assert share_field.evaluate("el => el.readOnly && el.selectionStart === 0 && el.selectionEnd === el.value.length")
        shared_url = share_field.input_value()
        assert shared_url == page.url.split("#")[0] + "#live-map"
        page.locator("#closeShare").click()
        expect(page.locator("#shareMap")).to_be_focused()
        page.goto("about:blank")
        page.goto(shared_url, wait_until="domcontentloaded")
        expect(page.locator("#eventList .event-card")).to_have_count(1)
        expect(page.locator("#eventList")).to_contain_text("Remote sprint")
        page.locator("#clearAtlas").click()
        expect(page.locator("#eventList .event-card")).to_have_count(4)
        command(page, "Brief me")
        expect(page.locator("#scoutReply a")).to_have_text("Remote sprint")

        command(page, "Find research on language")
        expect(page.locator("#deskCategory")).to_have_value("Research")
        expect(page.locator("#deskQuery")).to_have_value("language")
        expect(page.locator("#deskItems details")).to_have_count(1)
        expect(page.locator("#deskItems")).to_contain_text("Language research")
        page.locator("#deskQuery").fill("")
        first_paper = page.locator("#deskItems details").first
        first_paper.locator("summary").click()
        expect(first_paper.locator("a").first).to_be_visible()

        command(page, "Find projects about data")
        expect(page.locator("#search")).to_have_value("data")
        expect(page.locator("#board")).to_contain_text("Track public dataset freshness")
        page.locator("#search").fill("smoketest-no-matches")
        expect(page.locator("#board details")).to_have_count(0)
        page.locator("#search").fill("")
        if public:
            starter = page.locator("#board details").first
            starter.locator("summary").click()
            expect(starter).to_contain_text("GitHub")
            page.locator("#post").click()
            page.wait_for_url("https://github.com/Dineshjnld/India/issues/new*")
        else:
            page.locator("#post").click()
            form = page.locator("#entry")
            for name, value in {
                "author": "Browser QA", "title": "Browser smoke project", "skills": "Design",
                "task": "Review the map", "body": "A disposable local submission.",
            }.items():
                form.locator(f"[name={name}]").fill(value)
            form.locator(".primary").click()
            expect(page.locator("#editor")).to_be_hidden()
            project = page.locator("#board details").filter(has_text="Browser smoke project")
            project.locator("summary").click()
            project.get_by_role("button", name="Add contribution").click()
            form.locator("[name=author]").fill("Browser QA")
            form.locator("[name=body]").fill("A live board update.")
            form.locator(".primary").click()
            expect(project).to_contain_text("A live board update.")
        assert not errors, "\n".join(errors)
    finally:
        context.close()


if __name__ == "__main__":
    with TemporaryDirectory() as directory, editions(Path(directory)) as urls, sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            for public, url in enumerate(urls):
                check_edition(browser, url, bool(public))
                print(("Static/mobile" if public else "Self-hosted/desktop") + " smoke checks passed.", flush=True)
        finally:
            browser.close()
