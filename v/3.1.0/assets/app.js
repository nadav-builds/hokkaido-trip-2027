/* Hokkaido by Bike 2027 — renders data/trip.json into the guide. No build step needed. */
(function () {
  "use strict";
  const ROOT = document.documentElement.dataset.root || "";
  const IS_SNAPSHOT = ROOT !== "";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };
  const D = (iso) => new Date(iso + "T12:00:00");
  const fmt = (iso, o) => D(iso).toLocaleDateString("en-GB", o || { weekday: "short", day: "numeric", month: "short" });
  const todayISO = () => { const t = new Date(); return new Date(t.getTime() - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  const params = new URLSearchParams(location.search);
  const TODAY = params.get("today") || todayISO(); // ?today=2027-06-02 to preview "during the trip" mode

  // theme toggle
  const savedTheme = store.get("theme", null);
  if (savedTheme) document.documentElement.dataset.theme = savedTheme;

  function speak(text) {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "ja-JP"; u.rate = 0.8;
      const v = speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith("ja"));
      if (v) u.voice = v;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    } catch (e) {}
  }
  const canSpeak = "speechSynthesis" in window;

  const phraseHTML = (p) => `
    <div class="phrase">
      ${canSpeak ? `<button class="say" data-say="${esc(p.kana || p.jp)}" aria-label="Say ${esc(p.romaji)}">🔊</button>` : ""}
      <div>
        <div class="jp" lang="ja">${esc(p.jp)}${p.kana && p.kana !== p.jp ? ` <span class="pn" lang="ja">${esc(p.kana)}</span>` : ""}</div>
        <div class="ro">${esc(p.romaji)}${p.tone === "casual" ? ` <span class="chip" title="casual: for friends and each other">😊 casual</span>` : ""}</div>
        <div class="en">${esc(p.en)}</div>
        ${p.note ? `<div class="pn">${esc(p.note)}</div>` : ""}
      </div>
    </div>`;

  const list = (arr) => (arr && arr.length ? `<ul>${arr.map((x) => `<li>${x}</li>`).join("")}</ul>` : "");
  const typeChip = { ride: ["ai", "🚲 ride"], rest: ["matcha", "🌿 rest-ish"], tokyo: ["shu", "🗼 Tokyo"], fly: ["shu", "✈ travel"] };

  async function load() {
    const [trip, versions] = await Promise.all([
      fetch("data/trip.json", { cache: "no-cache" }).then((r) => r.json()),
      fetch(ROOT + "versions.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => []),
    ]);
    render(trip, versions);
  }

  function render(T, V) {
    const days = T.days;
    const rideDays = days.filter((d) => d.type === "ride" || d.type === "rest");
    const totalKm = rideDays.reduce((s, d) => s + (d.km || 0), 0);
    const totalClimb = rideDays.reduce((s, d) => s + (d.climb || 0), 0);
    const maxKm = Math.max(...days.map((d) => d.km || 0), 1);
    const first = days[0].date, last = days[days.length - 1].date;
    const todayDay = days.find((d) => d.date === TODAY);
    const latest = V.length ? V[V.length - 1].v : T.meta.version;
    const allPhrases = days.flatMap((d, i) => (d.jp || []).map((p) => ({ ...p, day: i, dayLabel: d.label })));

    const sec = (id, title, inner, lead) =>
      `<section class="block" id="${id}"><div class="wrap"><h2>${title}</h2>${lead ? `<p class="lead">${lead}</p>` : ""}${inner}</div></section>`;

    // ---------- hero / today ----------
    let todayCard;
    if (todayDay) {
      const p = (todayDay.jp || [])[0];
      todayCard = `<div class="card"><div class="label">Today · ${fmt(TODAY)}</div>
        <h3><a href="#${todayDay.id}">${esc(todayDay.label)} — ${esc(todayDay.title)}</a></h3>
        <p>${todayDay.km ? `≈${todayDay.km} km · ↑≈${todayDay.climb || 0} m · ` : ""}sleep: ${esc(todayDay.sleep || "—")}</p>
        ${p ? `<div class="jpbox">${phraseHTML(p)}</div>` : ""}</div>`;
    } else if (TODAY < first) {
      const n = Math.round((D(first) - D(TODAY)) / 864e5);
      const p = allPhrases[Math.abs(hash(TODAY)) % Math.max(allPhrases.length, 1)];
      todayCard = `<div class="card"><div class="label">Countdown</div>
        <h3>${n} days until we land in Tokyo</h3>
        <p class="pn">Phrase of the day, to start early:</p>
        ${p ? `<div class="jpbox">${phraseHTML(p)}</div>` : ""}</div>`;
    } else {
      todayCard = `<div class="card"><div class="label">After the trip</div><h3>おつかれさまでした!</h3><p>Otsukaresama deshita: "well done, you must be tired." It's what you say after a long effort together.</p></div>`;
    }
    const verCard = `<div class="card"><div class="label">Version</div>
      <h3>v${esc(T.meta.version)} <span class="pn">· ${esc(fmt(T.meta.updated, { day: "numeric", month: "short", year: "numeric" }))}</span></h3>
      <p>${esc(T.meta.versionNote || "")}</p>
      <div class="versions">${V.map((v) => (v.v === T.meta.version ? `<span class="cur">v${esc(v.v)}</span>` : `<a href="${ROOT}v/${esc(v.v)}/" title="${esc(v.note)}">v${esc(v.v)}</a>`)).join("")}
      ${IS_SNAPSHOT ? `<a href="${ROOT}">→ latest (v${esc(latest)})</a>` : ""}</div></div>`;

    const hero = `<header class="hero"><div class="wrap">
      <div class="kanji" lang="ja">北海道 · 自転車の旅</div>
      <h1>${esc(T.meta.title)}</h1>
      <p class="sub">${T.meta.subtitle}</p>
      <div class="chips">
        <span class="chip ai">${fmt(first)} → ${fmt(last)} 2027</span>
        <span class="chip">${rideDays.length} days in Hokkaido</span>
        <span class="chip">≈${totalKm} km · ↑≈${(totalClimb / 1000).toFixed(1)} km climbing</span>
        ${(T.meta.chips || []).map((c) => `<span class="chip ${esc(c.c || "")}">${esc(c.t)}</span>`).join("")}
      </div>
      ${IS_SNAPSHOT ? `<div class="note shu"><p>You're viewing an <b>old version (v${esc(T.meta.version)})</b>. <a href="${ROOT}">Go to the latest plan →</a></p></div>` : ""}
      <div class="today">${todayCard}${verCard}</div>
    </div></header>`;

    // ---------- toc ----------
    const tocItems = [
      ["glance", "Trip at a glance"], ...(T.sections || []).map((x) => [x.id, x.title]), ["map-sec", "Route map"], ["orca", "Orca hunt plan 🐋"], ["days", "Day by day"],
      ["tokyo", "Tokyo & Radiohead"], ["japanese", "Japanese, a little a day"], ["book", "Booking checklist"],
      ["practical", "Practical: bikes, bears, onsen…"], ["questions", "Open questions"], ["changes", "What changed & versions"], ["sources", "Sources"],
    ].filter(([id]) => id !== "orca" || T.orca).filter(([id]) => id !== "tokyo" || T.tokyo);
    const toc = `<section class="block" id="toc"><div class="wrap"><h2>Contents</h2><ol class="toc">${tocItems.map(([id, t]) => `<li><a href="#${id}">${t}</a></li>`).join("")}</ol></div></section>`;

    // ---------- glance ----------
    const glance = sec("glance", "Trip at a glance",
      `<div class="tablewrap"><table><thead><tr><th>Date</th><th>Day</th><th>Route</th><th>km</th><th>↑ m</th><th>Sleep</th></tr></thead><tbody>
      ${days.map((d) => `<tr class="t-${d.type} ${d.date === TODAY ? "is-today" : ""}">
        <td class="num">${fmt(d.date)}</td><td><a href="#${d.id}">${esc(d.label)}</a></td><td>${esc(d.short || d.title)}${d.foodflag ? ` <span title="${esc(d.foodflag)}">🍙</span>` : ""}</td>
        <td class="num">${d.km ? `<span class="kmbar" style="width:${Math.round((d.km / maxKm) * 46)}px"></span>≈${d.km}` : "—"}</td>
        <td class="num">${d.climb ? "≈" + d.climb : "—"}</td><td>${esc(d.sleep || "")}</td></tr>`).join("")}
      </tbody></table></div>
      <p class="pn">≈ every distance and climb is an estimate from the map, not a GPS track. We'll check each one in RideWithGPS before booking. Avg ≈${Math.round(totalKm / rideDays.length)} km over all ${rideDays.length} Hokkaido days, ≈${Math.round(totalKm / rideDays.filter((d) => d.type === "ride").length)} km on full riding days.</p>
      ${T.glanceNote ? `<div class="note">${T.glanceNote}</div>` : ""}`,
      T.meta.glanceLead);

    // ---------- map ----------
    const map = sec("map-sec", "Route map", `<div id="map" role="img" aria-label="Route map of Eastern Hokkaido"></div>
      <p class="pn">Lines are straight segments between waypoints, a sketch rather than the real road route. Tap a pin for the day.</p>`);

    // ---------- orca ----------
    const orca = T.orca ? sec("orca", T.orca.title, T.orca.html, T.orca.lead) : "";

    // ---------- days ----------
    const dayCard = (d) => {
      const [cls, lab] = typeChip[d.type] || ["", d.type];
      return `<article class="card day ${d.date === TODAY ? "is-today" : ""}" id="${d.id}">
        <header><span class="dnum">${esc(d.label)} · ${fmt(d.date)}</span><h3>${esc(d.title)}</h3></header>
        <div class="meta"><span class="chip ${cls}">${lab}</span>
          ${d.km ? `<span class="chip">≈${d.km} km</span>` : ""}${d.climb ? `<span class="chip">↑≈${d.climb} m</span>` : ""}
          ${d.sleep ? `<span class="chip">🛏 ${esc(d.sleep)}</span>` : ""}${d.foodflag ? `<span class="chip shu">🍙 ${esc(d.foodflag)}: carry food</span>` : ""}</div>
        ${d.intro ? `<p>${d.intro}</p>` : ""}
        <div class="cols"><div>
          ${d.plan ? `<div class="label">The day's plan</div>${list(d.plan)}` : ""}
          ${d.review ? `<div class="note shu"><p><b>Review note:</b> ${d.review}</p></div>` : ""}
        </div><div>
          ${d.wildlife ? `<div class="label">🦌 Wildlife</div>${list(d.wildlife)}` : ""}
          ${d.food ? `<div class="label">🍜 Eat</div>${list(d.food)}` : ""}
        </div></div>
        ${d.notes ? `<details><summary>Practical notes</summary>${list(d.notes)}</details>` : ""}
        ${d.jp && d.jp.length ? `<div class="jpbox"><div class="label" style="margin-top:0">🗣 Japanese for today</div>${d.jp.map(phraseHTML).join("")}${d.lesson ? `<p class="lesson">💡 ${d.lesson}</p>` : ""}</div>` : ""}
      </article>`;
    };
    const daysSec = sec("days", "Day by day", days.map(dayCard).join(""), T.meta.daysLead);

    // ---------- tokyo ----------
    const tokyo = T.tokyo ? sec("tokyo", T.tokyo.title, T.tokyo.html) : "";

    // ---------- japanese ----------
    const jp = allPhrases.length ? sec("japanese", "Japanese, a little a day",
      `${T.japanese ? T.japanese.intro : ""}
      <div class="grid2">
        <div class="card" id="flash"></div>
        <div class="card">${T.japanese ? T.japanese.etiquette : ""}</div>
      </div>
      <details style="margin-top:1rem"><summary>Full phrasebook (${allPhrases.length} phrases, in trip order)</summary>
        ${days.filter((d) => d.jp && d.jp.length).map((d) => `<div class="label">${esc(d.label)}: ${esc(d.short || d.title)}</div>${d.jp.map(phraseHTML).join("")}`).join("")}
      </details>`, "Each day adds 2–4 phrases you'll actually use that day. Tap 🔊 to hear them (uses your device's Japanese voice).") : "";

    // ---------- bookings ----------
    const checked = store.get("checks", {});
    const book = T.bookings ? sec("book", "Booking checklist",
      T.bookings.map((g) => `<div class="label">${esc(g.group)}</div><ul class="check">${g.items.map((it) =>
        `<li class="${checked[it.id] ? "done" : ""}"><input type="checkbox" id="c-${it.id}" data-id="${it.id}" ${checked[it.id] ? "checked" : ""}><span><label for="c-${it.id}">${it.text}</label></span></li>`).join("")}</ul>`).join(""),
      "Ticks are saved on this device only.") : "";

    const practical = T.practical ? sec("practical", "Practical", T.practical.map((p) => `<details ${p.open ? "open" : ""}><summary>${esc(p.title)}</summary>${p.html}</details>`).join("")) : "";
    const questions = T.questions ? sec("questions", "Open questions", `<p>These are ours to decide. Each answer becomes a new version.</p>${list(T.questions)}`) : "";
    const changes = sec("changes", "What changed & version history",
      `${T.changes || ""}<h3 style="margin-top:1.2rem">All versions</h3><ul class="vlist">${V.slice().reverse().map((v) =>
        `<li><b>v${esc(v.v)}</b> · ${esc(v.date)} — ${esc(v.note)} · ${v.v === T.meta.version ? "<i>(this page)</i>" : `<a href="${ROOT}v/${esc(v.v)}/">open</a>`}</li>`).join("")}</ul>
      <p class="pn">Each version is also a git tag. Add <code>?today=2027-06-02</code> to the URL to see the page as it will look on that day of the trip.</p>`);
    const sources = T.sources ? sec("sources", "Sources & credits", list(T.sources.map((s) => `<a href="${esc(s.u)}" rel="noopener">${esc(s.t)}</a>${s.n ? ` — ${esc(s.n)}` : ""}`))) : "";

    const top = `<nav class="topbar"><div class="wrap"><a class="brand" href="#">北海道 2027</a>
      ${tocItems.slice(0, 8).map(([id, t]) => `<a href="#${id}">${t.replace(/ [🐋]/u, "")}</a>`).join("")}
      <button class="btn" id="theme" aria-label="Toggle dark mode">◐</button></div></nav>`;

    const extra = (T.sections || []).map((x) => sec(x.id, x.title, x.html, x.lead)).join("");
    document.getElementById("app").innerHTML = top + hero + toc + glance + extra + map + orca + daysSec + tokyo + jp + book + practical + questions + changes + sources +
      `<footer><div class="wrap">v${esc(T.meta.version)} · built from <a href="https://github.com/${esc(T.meta.repo)}">${esc(T.meta.repo)}</a> · map © OpenStreetMap contributors · calendar feed: <a href="${ROOT}trip.ics">trip.ics</a></div></footer>`;

    // interactions
    document.addEventListener("click", (e) => {
      const b = e.target.closest(".say"); if (b) speak(b.dataset.say);
    });
    document.getElementById("theme").onclick = () => {
      const cur = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      const nx = cur === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = nx; store.set("theme", nx);
    };
    document.querySelectorAll(".check input").forEach((cb) => cb.addEventListener("change", () => {
      const c = store.get("checks", {}); c[cb.dataset.id] = cb.checked; store.set("checks", c);
      cb.closest("li").classList.toggle("done", cb.checked);
    }));
    drawMap(days);
    if (allPhrases.length) flashcards(allPhrases, days);
    if (location.hash) { const el = document.querySelector(location.hash); if (el) el.scrollIntoView(); }
  }

  function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

  function drawMap(days) {
    if (!window.L) { document.getElementById("map").innerHTML = '<p class="loading">Map needs a connection.</p>'; return; }
    const m = L.map("map", { scrollWheelZoom: false });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap contributors" }).addTo(m);
    const bounds = [];
    const css = getComputedStyle(document.documentElement);
    days.forEach((d) => {
      if (!d.route || !d.route.length) return;
      const color = d.type === "rest" ? css.getPropertyValue("--matcha").trim() : css.getPropertyValue("--ai").trim();
      if (d.route.length > 1) L.polyline(d.route, { color, weight: 4, opacity: 0.8, dashArray: d.type === "rest" ? "6 6" : null }).addTo(m);
      d.route.forEach((p) => bounds.push(p));
      const end = d.route[d.route.length - 1];
      const n = d.label.replace(/\D+/g, "");
      const icon = L.divIcon({ className: "", html: `<div class="daypin ${d.type === "rest" ? "rest" : ""}">${n}</div>`, iconSize: [24, 24], iconAnchor: [12, 12] });
      L.marker(end, { icon }).addTo(m).bindPopup(`<b>${esc(d.label)}</b>: ${esc(d.title)}<br>${d.km ? "≈" + d.km + " km · " : ""}🛏 ${esc(d.sleep || "")}<br><a href="#${d.id}">Open day →</a>`);
    });
    if (bounds.length) m.fitBounds(bounds, { padding: [20, 20] });
  }

  function flashcards(P, days) {
    const box = document.getElementById("flash");
    const known = store.get("known", {});
    let upto = store.get("upto", days.length - 1);
    let deck = [], i = 0, shown = false;
    const build = () => { deck = P.filter((p) => p.day <= upto && !known[p.romaji]); deck.sort(() => Math.random() - 0.5); i = 0; shown = false; };
    const draw = () => {
      const pool = P.filter((p) => p.day <= upto);
      const k = pool.filter((p) => known[p.romaji]).length;
      const card = deck[i];
      box.innerHTML = `<div class="label" style="margin-top:0">Practice</div>
        <label class="pn">Phrases up to: <select id="upto">${days.map((d, j) => (d.jp && d.jp.length ? `<option value="${j}" ${j === upto ? "selected" : ""}>${esc(d.label)} (${fmt(d.date)})</option>` : "")).join("")}</select></label>
        <div class="progress"><i style="width:${pool.length ? (k / pool.length) * 100 : 0}%"></i></div>
        <div class="pn">${k} / ${pool.length} learned</div>
        <div class="flash">${card ? `<div class="q">“${esc(card.en)}”</div>
          <div class="a">${shown ? `<div class="jp" lang="ja">${esc(card.jp)}</div><div class="ro">${esc(card.romaji)}</div>${card.note ? `<div class="pn">${esc(card.note)}</div>` : ""}` : `<span class="pn">Say it out loud, then reveal.</span>`}</div>
          <div class="controls">${shown
            ? `${canSpeak ? `<button class="btn say" data-say="${esc(card.kana || card.jp)}">🔊 hear it</button>` : ""}<button class="btn" id="again">Again</button><button class="btn primary" id="got">Got it ✓</button>`
            : `<button class="btn primary" id="reveal">Reveal</button>`}</div>`
          : `<div class="q">全部できた! <span class="pn">(zenbu dekita: "got them all!")</span></div><div class="controls"><button class="btn" id="reset">Reset progress</button></div>`}</div>`;
      const on = (id, f) => { const el = document.getElementById(id); if (el) el.onclick = f; };
      on("reveal", () => { shown = true; draw(); });
      on("again", () => { deck.push(deck.splice(i, 1)[0]); shown = false; draw(); });
      on("got", () => { known[card.romaji] = 1; store.set("known", known); deck.splice(i, 1); shown = false; draw(); });
      on("reset", () => { for (const k in known) delete known[k]; store.set("known", known); build(); draw(); });
      document.getElementById("upto").onchange = (e) => { upto = +e.target.value; store.set("upto", upto); build(); draw(); };
    };
    build(); draw();
  }

  if ("serviceWorker" in navigator && !IS_SNAPSHOT && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  load().catch((e) => { document.getElementById("app").innerHTML = `<p class="loading">Couldn't load the plan (${esc(e.message)}).</p>`; });
})();
