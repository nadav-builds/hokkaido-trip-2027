# Hokkaido by Bike 2027

A live trip guide: **https://nadav-builds.github.io/hokkaido-trip-2027/**

Tokyo (27 May) → 13 days cycling Eastern Hokkaido, Memanbetsu → Kushiro (28 May – 9 Jun) → Tokyo → Radiohead at Saitama Super Arena (12 Jun 2027). Includes daily Japanese phrases with audio and flashcards, a booking checklist, a calendar feed (`trip.ics`) and offline mode.

## How it works
- **All content lives in `data/trip.json`.** `index.html` + `assets/app.js` render it, with no build step needed to view.
- `python3 scripts/build.py` regenerates `trip.ics` and stamps the offline cache.
- **Versioning:** every plan change is a semver release, recorded three ways:
  1. `versions.json` (shown as the version bar on the page),
  2. a frozen copy under `v/<version>/` (old plans stay readable),
  3. a git tag `v<version>`.

```sh
# edit data/trip.json, bump meta.version + meta.updated + meta.versionNote, then:
python3 scripts/build.py release 2.1.0 "Added Lake Akan as day 14"
git add -A && git commit -m "v2.1.0: Added Lake Akan as day 14" && git tag v2.1.0 && git push --follow-tags
```
Major = route reshuffle, minor = added or changed days and bookings, patch = fixes and wording.

Preview "during the trip" mode: `?today=2027-06-02`.

Format inspired by [toldry/guatemala-trip-2026](https://toldry.github.io/guatemala-trip-2026/).
