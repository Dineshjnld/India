"""Refresh the public technology desk using keyless publisher feeds."""
import json
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "web" / "tech-desk.json"
NOW = datetime.now(timezone.utc)
STAMP = NOW.isoformat()
INDIA = re.compile(r"India|Bengaluru|Bangalore|Hyderabad|Mumbai|Chennai|Pune|Delhi|Gurugram", re.I)
TECH = re.compile(r"engineer|developer|technical|data scien|machine learning|cloud|security", re.I)


def fetch(url):
    return json.loads(subprocess.check_output(
        ["curl", "-fsSL", "--max-time", "25", "--retry", "1", url]))


def jobs():
    rows = fetch("https://boards-api.greenhouse.io/v1/boards/stripe/jobs")["jobs"]
    return [dict(title=r["title"], url=r["absolute_url"], source="Stripe Careers",
                 meta=r["location"]["name"], date=r.get("first_published") or r["updated_at"],
                 detail="Location as listed by Stripe. See the role for responsibilities, qualifications and application details.")
            for r in sorted(rows, key=lambda r: r.get("first_published") or "", reverse=True)
            if INDIA.search(r["location"]["name"]) and TECH.search(r["title"])][:24]


def research():
    rows = fetch("https://huggingface.co/api/daily_papers?limit=20")
    return [dict(title=r["title"], url="https://huggingface.co/papers/" + r["paper"]["id"],
                 source="Hugging Face Daily Papers", date=r["paper"]["publishedAt"],
                 meta=f'{r["paper"].get("upvotes", 0)} community votes · Research paper',
                 detail=r["summary"]) for r in sorted(rows, key=lambda r: r["paper"].get("upvotes", 0), reverse=True)]


def news():
    rows = fetch("https://dev.to/api/articles?top=7&per_page=16")
    return [dict(title=r["title"], url=r["url"], source="DEV Community", date=r["published_at"],
                 meta=f'{r["user"]["name"]} · {r["reading_time_minutes"]} min · '+", ".join(r["tag_list"]),
                 detail=r["description"]) for r in rows]


def contests():
    rows = fetch("https://codeforces.com/api/contest.list?gym=false")["result"]
    return [dict(title=r["name"], url=f'https://codeforces.com/contests/{r["id"]}', source="Codeforces",
                 date=datetime.fromtimestamp(r["startTimeSeconds"], timezone.utc).isoformat(),
                 meta=f'{r["durationSeconds"]//60} minutes · {r["type"]}',
                 detail="Online programming competition. Check the organizer for division eligibility and registration.")
            for r in sorted(rows,key=lambda r:r.get("startTimeSeconds",0))
            if r.get("phase")=="BEFORE" and r.get("startTimeSeconds",0)>NOW.timestamp()][:16]


if __name__ == "__main__":
    desk = json.loads(DEST.read_text()) if DEST.exists() else {}
    with ThreadPoolExecutor(max_workers=4) as executor:
        tasks = {key: executor.submit(loader) for key,loader in
                 [("Jobs",jobs),("Competitions",contests),("Research",research),("Developer news",news)]}
        for key,task in tasks.items():
            try:
                desk[key] = dict(checked=STAMP, items=task.result(), delayed=False)
            except (ValueError, KeyError, TypeError, subprocess.SubprocessError) as exc:
                print(f"{key} refresh failed: {exc}")
                desk.setdefault(key, dict(items=[],checked=None))["delayed"] = True
    tmp = DEST.with_suffix(".tmp")
    tmp.write_text(json.dumps(desk, ensure_ascii=False, separators=(",",":")))
    tmp.replace(DEST)
