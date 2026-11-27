#!/usr/bin/env python3
"""Build + release helper. Python 3 stdlib only.

  python3 scripts/build.py                     # regenerate trip.ics + stamp the offline cache
  python3 scripts/build.py release 2.1.0 "Short note about what changed"

A release:
  1. checks data/trip.json meta.version == the version you pass (edit it first),
  2. appends the version to versions.json,
  3. rebuilds, then freezes a full copy of the site under v/<version>/,
  4. prints the git commands to commit + tag it.
"""
import datetime as dt
import json
import pathlib
import re
import shutil
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE_URL = "https://nadav-builds.github.io/hokkaido-trip-2027/"


def load_trip():
    return json.loads((ROOT / "data/trip.json").read_text(encoding="utf-8"))


def strip_html(s):
    return re.sub(r"<[^>]+>", "", s or "")


def ics_escape(s):
    return s.replace("\\", "\\\\").replace(";", r"\;").replace(",", r"\,").replace("\n", r"\n")


def fold(line):
    # RFC 5545: lines max 75 octets, continuation lines start with a space
    out, b = [], line.encode("utf-8")
    while len(b) > 75:
        cut = 75
        while (b[cut] & 0xC0) == 0x80:  # don't split a UTF-8 char
            cut -= 1
        out.append(b[:cut].decode("utf-8"))
        b = b" " + b[cut:]
    out.append(b.decode("utf-8"))
    return "\r\n".join(out)


def build_ics(trip):
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//hokkaido-trip-2027//EN", "CALSCALE:GREGORIAN",
             "X-WR-CALNAME:Hokkaido by Bike 2027", "X-WR-TIMEZONE:Asia/Tokyo"]
    for d in trip["days"]:
        start = dt.date.fromisoformat(d["date"])
        end = start + dt.timedelta(days=1)
        title = f'{d["label"]}: {d.get("short") or d["title"]}'
        if d.get("km"):
            title += f' (≈{d["km"]} km)'
        desc = [strip_html(x) for x in d.get("plan", [])]
        if d.get("sleep"):
            desc.append("Sleep: " + d["sleep"])
        for p in d.get("jp", [])[:2]:
            desc.append(f'🗣 {p["jp"]} ({p["romaji"]}) = {p["en"]}')
        desc.append(SITE_URL + "#" + d["id"])
        lines += ["BEGIN:VEVENT", f'UID:{d["id"]}@hokkaido-trip-2027', f"DTSTAMP:{now}",
                  f"DTSTART;VALUE=DATE:{start:%Y%m%d}", f"DTEND;VALUE=DATE:{end:%Y%m%d}",
                  "SUMMARY:" + ics_escape(title), "DESCRIPTION:" + ics_escape("\n".join(desc)),
                  "URL:" + SITE_URL + "#" + d["id"], "END:VEVENT"]
        for ev in d.get("events", []):  # timed events, e.g. cruises / concert (Asia/Tokyo local time)
            s = dt.datetime.fromisoformat(f'{d["date"]}T{ev["start"]}')
            e = dt.datetime.fromisoformat(f'{d["date"]}T{ev["end"]}')
            lines += ["BEGIN:VEVENT", f'UID:{d["id"]}-{ev["start"].replace(":", "")}@hokkaido-trip-2027', f"DTSTAMP:{now}",
                      f"DTSTART;TZID=Asia/Tokyo:{s:%Y%m%dT%H%M%S}", f"DTEND;TZID=Asia/Tokyo:{e:%Y%m%dT%H%M%S}",
                      "SUMMARY:" + ics_escape(ev["title"]), "DESCRIPTION:" + ics_escape(ev.get("note", "") + "\n" + SITE_URL + "#" + d["id"]),
                      "END:VEVENT"]
    lines.append("END:VCALENDAR")
    (ROOT / "trip.ics").write_text("\r\n".join(fold(l) for l in lines) + "\r\n", encoding="utf-8")


def stamp_sw(version):
    sw = ROOT / "sw.js"
    sw.write_text(re.sub(r'const CACHE = "hokkaido-v[^"]*";', f'const CACHE = "hokkaido-v{version}";', sw.read_text()), encoding="utf-8")


def build():
    trip = load_trip()
    build_ics(trip)
    stamp_sw(trip["meta"]["version"])
    print(f'built v{trip["meta"]["version"]}: trip.ics ({len(trip["days"])} days), sw.js cache stamped')
    return trip


def release(version, note):
    trip = load_trip()
    if trip["meta"]["version"] != version:
        sys.exit(f'data/trip.json meta.version is {trip["meta"]["version"]!r}; set it to {version!r} first.')
    vpath = ROOT / "versions.json"
    versions = json.loads(vpath.read_text()) if vpath.exists() else []
    versions = [v for v in versions if v["v"] != version]
    versions.append({"v": version, "date": trip["meta"]["updated"], "note": note})
    vpath.write_text(json.dumps(versions, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    build()
    snap = ROOT / "v" / version
    if snap.exists():
        shutil.rmtree(snap)
    (snap / "data").mkdir(parents=True)
    shutil.copytree(ROOT / "assets", snap / "assets")
    shutil.copy(ROOT / "data/trip.json", snap / "data/trip.json")
    html = (ROOT / "index.html").read_text(encoding="utf-8").replace('data-root=""', 'data-root="../../"')
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', "")
    (snap / "index.html").write_text(html, encoding="utf-8")
    print(f"froze snapshot -> v/{version}/")
    print(f'next:  git add -A && git commit -m "v{version}: {note}" && git tag v{version} && git push --follow-tags')


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "release":
        if len(sys.argv) < 4:
            sys.exit(__doc__)
        release(sys.argv[2], sys.argv[3])
    else:
        build()
