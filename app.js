"use strict";
const SITE = "https://www.al-badr.net";
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const $ = id => document.getElementById(id);
const st = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const norm = s => String(s).replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();
const fmt = t => { t = Math.max(0, Math.floor(t || 0)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };

let CATS = [], SERIES = {};             // id -> {id,t,n,cid,cname}
const lessons = {};                     // sid -> items[] | null (لا بيانات)
let favs = st.get("bd_favs", []), recent = st.get("bd_recent", []);
let pos = st.get("bd_pos", {});         // "sid/d" -> {t,dur,done}
let last = st.get("bd_last", null);     // {sid,d}
let speed = st.get("bd_speed", 1);
let view = { tab: st.get("bd_tab", "home"), sid: null };
let cur = null;                         // {sid, idx}

const au = $("au");

async function loadSeries(sid) {
  if (sid in lessons) return lessons[sid];
  try {
    const r = await fetch("data/" + sid + ".json", { cache: "no-cache" });
    if (!r.ok) throw 0;
    const j = await r.json();
    lessons[sid] = j.items && j.items.length ? j.items : null;
  } catch (e) { lessons[sid] = null; }
  return lessons[sid];
}
const key = (sid, d) => sid + "/" + d;
const saveAll = () => { st.set("bd_pos", pos); st.set("bd_last", last); };

/* ---------- الواجهة ---------- */
function drawTabs() {
  const tabs = [["home", "الرئيسية"], ["fav", "★ المفضلة"]].concat(CATS.map(c => [c.id, c.name]));
  $("tabs").innerHTML = tabs.map(([k, v]) => `<button class="tab" data-k="${k}" aria-pressed="${!view.sid && k === view.tab}">${esc(v)}</button>`).join("");
}
function seriesRow(s) {
  const on = favs.includes(s.id);
  return `<div class="item"><button class="go" data-s="${s.id}"><span class="t">${esc(s.t)}</span><span class="m">${esc(s.cname)}${s.n ? " · " + s.n + " درس" : ""}</span></button><button class="ib fav${on ? " on" : ""}" data-f="${s.id}" aria-label="المفضلة">${on ? "★" : "☆"}</button></div>`;
}
function lessonRow(sid, x, i) {
  const p = pos[key(sid, x.d)], isNow = cur && cur.sid === sid && cur.idx === i;
  const pct = p && p.dur ? Math.min(100, p.t / p.dur * 100) : 0;
  return `<div class="item${isNow ? " now" : ""}${p && p.done ? " done" : ""}"><button class="go" data-l="${i}"><span class="t">${p && p.done ? "✓ " : ""}${esc(x.t)}</span>${p && !p.done && p.t > 5 ? `<span class="m">وقفت عند ${fmt(p.t)}</span><span class="bar"><i style="width:${pct}%"></i></span>` : ""}</button><a class="ib" href="${SITE}${esc(x.a)}" target="_blank" rel="noopener" aria-label="تحميل" title="تحميل MP3" style="font-size:18px;text-decoration:none;display:grid;place-items:center">⬇</a></div>`;
}
async function draw() {
  const L = $("list"), q = norm($("q").value.trim());
  $("back").hidden = !view.sid;
  drawTabs();
  if (q) {
    const all = Object.values(SERIES).filter(s => norm(s.t + " " + s.cname).includes(q));
    let h = `<div class="sec">${all.length} سلسلة</div>` + all.map(seriesRow).join("");
    const lh = [];
    for (const [sid, items] of Object.entries(lessons)) if (items) items.forEach((x, i) => { if (norm(x.t).includes(q) && lh.length < 60) lh.push({ sid: +sid, x, i }); });
    if (lh.length) h += `<div class="sec">دروس من السلاسل اللي فتحتها</div>` + lh.map(o => `<div class="item"><button class="go" data-ls="${o.sid}:${o.i}"><span class="t">${esc(o.x.t)}</span><span class="m">${esc(SERIES[o.sid] ? SERIES[o.sid].t : "")}</span></button></div>`).join("");
    if (!all.length && !lh.length) h = `<div class="empty">ما فيش نتيجة.</div>`;
    L.innerHTML = h; return;
  }
  if (view.sid) {
    const s = SERIES[view.sid] || { t: "سلسلة " + view.sid, cname: "" };
    $("h").textContent = s.t;
    L.innerHTML = `<div class="empty">جاري تحميل الدروس…</div>`;
    const items = await loadSeries(view.sid);
    const on = favs.includes(view.sid);
    let h = `<div class="head2"><h2>${esc(s.t)}</h2><button class="ib fav${on ? " on" : ""}" data-f="${view.sid}" aria-label="المفضلة">${on ? "★" : "☆"}</button></div>`;
    if (!items) h += `<div class="note">دروس السلسلة دي لسه ما اتجمعتش في البرنامج. تقدر تسمعها من <a href="${SITE}/sub/${view.sid}" target="_blank" rel="noopener">صفحتها على الموقع الرسمي</a>.</div>`;
    else h += `<div class="sec">${items.length} درس</div>` + items.map((x, i) => lessonRow(view.sid, x, i)).join("");
    L.innerHTML = h; return;
  }
  $("h").textContent = "دروس الشيخ عبد الرزاق البدر";
  let h = "";
  if (view.tab === "home") {
    if (last && SERIES[last.sid]) {
      const items = await loadSeries(last.sid);
      const i = items ? items.findIndex(x => x.d === last.d) : -1;
      if (i >= 0) { const p = pos[key(last.sid, last.d)]; h += `<div class="sec">كمّل من حيث وقفت</div><div class="item now"><button class="go" data-ls="${last.sid}:${i}"><span class="t">▶ ${esc(items[i].t)}</span><span class="m">${esc(SERIES[last.sid].t)}${p ? " · " + fmt(p.t) : ""}</span></button></div>`; }
    }
    const rr = recent.map(id => SERIES[id]).filter(Boolean);
    if (rr.length) h += `<div class="sec">فتحتها مؤخرًا</div>` + rr.map(seriesRow).join("");
    const ff = favs.map(id => SERIES[id]).filter(Boolean);
    if (ff.length) h += `<div class="sec">المفضلة</div>` + ff.map(seriesRow).join("");
    if (!h) h = `<div class="note">اختار قسم من فوق أو ابحث باسم الكتاب، وافتح السلسلة واضغط على أي درس يشتغل هنا. البرنامج بيفتكر انت وقفت فين في كل درس.</div>`;
    const lec = CATS.find(c => c.id === "cm");
    if (lec) h += `<div class="sec">${esc(lec.name)}</div>` + lec.series.map(s => seriesRow(SERIES[s.id])).join("");
  } else if (view.tab === "fav") {
    const ff = favs.map(id => SERIES[id]).filter(Boolean);
    h = ff.length ? ff.map(seriesRow).join("") : `<div class="empty">لسه ما ضفتش حاجة للمفضلة. اضغط ☆ جنب أي سلسلة.</div>`;
  } else {
    const c = CATS.find(c => c.id === view.tab);
    h = c ? `<div class="sec">${c.series.length} سلسلة</div>` + c.series.map(s => seriesRow(SERIES[s.id])).join("") : "";
  }
  L.innerHTML = h;
}
function openSeries(sid, push = true) {
  view.sid = sid; $("q").value = "";
  recent = [sid, ...recent.filter(x => x !== sid)].slice(0, 8); st.set("bd_recent", recent);
  if (push) history.pushState({ sid }, "", "#s" + sid);
  draw(); window.scrollTo(0, 0);
}

/* ---------- المشغّل ---------- */
async function playAt(sid, idx, autoplay = true) {
  const items = await loadSeries(sid); if (!items || !items[idx]) return;
  const x = items[idx];
  cur = { sid, idx }; last = { sid, d: x.d }; saveAll();
  $("perr").hidden = true;
  au.src = SITE + x.a;
  au.playbackRate = speed;
  const p = pos[key(sid, x.d)];
  const startAt = p && !p.done && p.t > 5 ? p.t - 3 : 0;
  au.addEventListener("loadedmetadata", () => { if (startAt) au.currentTime = startAt; au.playbackRate = speed; }, { once: true });
  $("pt").textContent = x.t; $("ps").textContent = SERIES[sid] ? SERIES[sid].t : "";
  $("player").classList.add("show");
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: x.t, artist: "الشيخ عبد الرزاق البدر", album: SERIES[sid] ? SERIES[sid].t : "", artwork: [{ src: "icon.svg", sizes: "512x512", type: "image/svg+xml" }] });
  }
  if (autoplay) au.play().catch(() => {});
  if (view.sid === sid) draw();
}
function step(d) { if (!cur) return; const items = lessons[cur.sid]; const n = cur.idx + d; if (items && items[n]) playAt(cur.sid, n); }
let lastSave = 0;
function savePos(force) {
  if (!cur || !lessons[cur.sid]) return;
  const x = lessons[cur.sid][cur.idx]; if (!x || !isFinite(au.duration)) return;
  const done = au.duration > 0 && au.currentTime / au.duration > 0.97;
  pos[key(cur.sid, x.d)] = { t: Math.floor(au.currentTime), dur: Math.floor(au.duration), done };
  if (force || Date.now() - lastSave > 5000) { lastSave = Date.now(); saveAll(); }
}
au.addEventListener("timeupdate", () => {
  if (isFinite(au.duration) && !seeking) $("seek").value = Math.round(au.currentTime / au.duration * 1000);
  $("cur").textContent = fmt(au.currentTime); $("dur").textContent = fmt(au.duration);
  savePos(false);
});
au.addEventListener("play", () => { $("play").textContent = "⏸"; $("play").setAttribute("aria-label", "إيقاف مؤقت"); });
au.addEventListener("pause", () => { $("play").textContent = "▶"; $("play").setAttribute("aria-label", "تشغيل"); savePos(true); });
au.addEventListener("ended", () => { savePos(true); step(1); });
au.addEventListener("error", () => {
  if (!cur || !lessons[cur.sid]) return;
  const x = lessons[cur.sid][cur.idx];
  $("perr").innerHTML = `الدرس ما اشتغلش هنا. جرّب تفتحه من <a href="${SITE}/detail/${esc(x.d)}" target="_blank" rel="noopener">صفحته على الموقع</a>.`;
  $("perr").hidden = false;
});
let seeking = false;
$("seek").addEventListener("input", () => { seeking = true; if (isFinite(au.duration)) $("cur").textContent = fmt($("seek").value / 1000 * au.duration); });
$("seek").addEventListener("change", () => { if (isFinite(au.duration)) au.currentTime = $("seek").value / 1000 * au.duration; seeking = false; });
$("play").onclick = () => au.paused ? au.play().catch(() => {}) : au.pause();
$("rew").onclick = () => { au.currentTime = Math.max(0, au.currentTime - 15); };
$("fwd").onclick = () => { au.currentTime = Math.min(au.duration || 1e9, au.currentTime + 30); };
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
function setSpeed(s) { speed = s; au.playbackRate = s; st.set("bd_speed", s); $("speed").textContent = s + "×"; }
$("speed").onclick = () => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] || 1);
if ("mediaSession" in navigator) {
  const ms = navigator.mediaSession;
  ms.setActionHandler("play", () => au.play());
  ms.setActionHandler("pause", () => au.pause());
  ms.setActionHandler("previoustrack", () => step(-1));
  ms.setActionHandler("nexttrack", () => step(1));
  try { ms.setActionHandler("seekbackward", () => $("rew").onclick()); ms.setActionHandler("seekforward", () => $("fwd").onclick()); } catch (e) {}
}
window.addEventListener("pagehide", () => savePos(true));
document.addEventListener("visibilitychange", () => { if (document.hidden) savePos(true); });

/* ---------- الأحداث ---------- */
$("tabs").onclick = e => { const b = e.target.closest(".tab"); if (!b) return; view.tab = b.dataset.k; view.sid = null; st.set("bd_tab", view.tab); $("q").value = ""; if (location.hash) history.pushState({}, "", location.pathname); draw(); window.scrollTo(0, 0); };
$("list").onclick = e => {
  const f = e.target.closest("[data-f]");
  if (f) { const id = +f.dataset.f; favs = favs.includes(id) ? favs.filter(x => x !== id) : [id, ...favs]; st.set("bd_favs", favs); draw(); return; }
  const s = e.target.closest("[data-s]"); if (s) { openSeries(+s.dataset.s); return; }
  const l = e.target.closest("[data-l]"); if (l && view.sid) { playAt(view.sid, +l.dataset.l); return; }
  const ls = e.target.closest("[data-ls]"); if (ls) { const [sid, i] = ls.dataset.ls.split(":").map(Number); playAt(sid, i); }
};
$("back").onclick = () => history.back();
window.addEventListener("popstate", () => { const m = location.hash.match(/^#s(\d+)$/); view.sid = m ? +m[1] : null; draw(); });
$("q").oninput = draw;

/* ---------- البداية ---------- */
(async function init() {
  setSpeed(SPEEDS.includes(speed) ? speed : 1);
  try { const r = await fetch("data/series.json"); CATS = await r.json(); }
  catch (e) { $("list").innerHTML = `<div class="empty">تعذّر تحميل الفهرس. تأكد من الإنترنت.</div>`; return; }
  CATS.forEach(c => c.series.forEach(s => { SERIES[s.id] = { id: s.id, t: s.t, n: s.n, cid: c.id, cname: c.name }; }));
  if (!["home", "fav"].includes(view.tab) && !CATS.some(c => c.id === view.tab)) view.tab = "home";
  const m = location.hash.match(/^#s(\d+)$/); if (m) view.sid = +m[1];
  await draw();
  if (last && SERIES[last.sid]) { const items = await loadSeries(last.sid); const i = items ? items.findIndex(x => x.d === last.d) : -1; if (i >= 0) playAt(last.sid, i, false); }
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
