"use strict";

/* =========================================================
   Iron Log: workout and weight logger (offline PWA)
   All data lives in localStorage under STORE_KEY.
   ========================================================= */

const STORE_KEY = "ironlog.v1";
const APP_VERSION = "1.5";

// Fixed 7-day order that repeats; it advances one step per calendar day.
const SCHEDULE = ["anterior", "posterior", "rest", "anterior", "posterior", "rest", "rest"];
const TYPE_NAME = { anterior: "Anterior", posterior: "Posterior", rest: "Rest" };
const TYPE_CLS = { anterior: "a", posterior: "p", rest: "r" };

// The user's split, taken from their monthly workout sheet.
const DEFAULT_SOURCE = "جدول تمارين شهري.xlsx";
const DEFAULT_EXERCISES = {
  anterior: [
    "Lateral Raises Cable",
    "Chest Press",
    "Pec Fly",
    "Triceps Pulldown",
    "Abs",
    "Leg Extension",
    "Adductors",
  ],
  posterior: [
    "Pulldown",
    "Upper Back",
    "Pullover",
    "Biceps Curl",
    "Hammer Curl",
    "Leg Curl",
    "Glutes",
    "Calves",
  ],
};

/* ---------------- Icons ---------------- */
const I = {
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M12 2.5V6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.3-5.6M4 4v3.5h3.5"/></svg>',
  share: '<svg class="share-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
};

/* ---------------- Dates ---------------- */
const pad = (n) => String(n).padStart(2, "0");
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
};
const todayISO = () => toISO(new Date());
const addDays = (s, n) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
};
const diffDays = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 864e5);
const LOCALE = "ar-u-ca-gregory-nu-latn";
const fmtDayMonth = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long" });
const fmtMonthYear = new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric" });
const WD_LONG = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const WD_SHORT = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const weekdayOf = (iso) => fromISO(iso).getDay();


/* ---------------- Arabic counting ---------------- */
// forms: [one, two, few(3-10), many(11+)]
const FORMS = {
  set: ["مجموعة واحدة", "مجموعتان", "مجموعات", "مجموعة"],
  ex: ["تمرين واحد", "تمرينان", "تمارين", "تمرينًا"],
  day: ["يوم واحد", "يومين", "أيام", "يومًا"],
};
function countText(n, key) {
  const f = FORMS[key];
  if (n === 1) return f[0];
  if (n === 2) return f[1];
  if (n >= 3 && n <= 10) return `${n} ${f[2]}`;
  return `${n} ${f[3]}`;
}
function setWord(n) {
  if (n === 1) return "مجموعة";
  if (n === 2) return "مجموعتان";
  if (n >= 3 && n <= 10) return "مجموعات";
  return n === 0 ? "مجموعات" : "مجموعة";
}

/* ---------------- Helpers ---------------- */
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const norm = (s) => String(s).toLowerCase().replace(/[\s\-_.()]+/g, " ").trim();
const fmtW = (w) => (w == null || w === "" ? "" : String(Math.round(w * 100) / 100));
function parseW(s) {
  s = String(s)
    .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
    .replace(/[٫,]/g, ".")
    .replace(/[^\d.]/g, "");
  if (!s) return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.min(n, 2000) : null;
}
const fmtR = (r) => (r == null || r === "" ? "" : String(r));
function parseR(s) {
  const n = parseW(s);
  return n == null ? null : Math.min(Math.round(n), 999);
}
// "60 ×10" style label for a set; either half may be missing
function chipHTML(s) {
  if (s.w == null && s.r == null) return `<span class="chip-w empty">–</span>`;
  return `<span class="chip-w ${s.t === "w" ? "is-warm" : ""}">${chipText(s)}</span>`;
}
function chipText(s) {
  const w = s.w == null ? "–" : fmtW(s.w);
  return s.r == null ? w : `${w}<small>×${s.r}</small>`;
}
const fmtClock = (sec) => `${Math.floor(sec / 60)}:${pad(Math.max(0, sec % 60))}`;
const unitLabel = () => (S.settings.unit === "lb" ? "lb" : "كجم");

/* ---------------- State ---------------- */
function defaultState() {
  return {
    v: 1,
    cycleStart: todayISO(),
    templates: {
      anterior: DEFAULT_EXERCISES.anterior.map((name) => ({ id: uid(), name })),
      posterior: DEFAULT_EXERCISES.posterior.map((name) => ({ id: uid(), name })),
    },
    logs: {},
    overrides: {},
    ranges: {},
    notes: {},
    settings: {
      step: 2.5,
      unit: "kg",
      imported: DEFAULT_SOURCE,
      hideInstall: false,
      hideImport: false,
      rest: 90,
      autoRest: true,
      keepAwake: true,
      weekStart: 0,
      bar: 0,
    },
  };
}
function normalizeState(s) {
  const d = defaultState();
  if (!s || typeof s !== "object") return d;
  return {
    v: 1,
    cycleStart: /^\d{4}-\d{2}-\d{2}$/.test(s.cycleStart) ? s.cycleStart : d.cycleStart,
    templates: {
      anterior: Array.isArray(s.templates?.anterior) ? s.templates.anterior : d.templates.anterior,
      posterior: Array.isArray(s.templates?.posterior) ? s.templates.posterior : d.templates.posterior,
    },
    logs: s.logs && typeof s.logs === "object" ? s.logs : {},
    overrides: s.overrides && typeof s.overrides === "object" ? s.overrides : {},
    ranges: s.ranges && typeof s.ranges === "object" ? s.ranges : {},
    notes: s.notes && typeof s.notes === "object" ? s.notes : {},
    settings: (() => {
      const st = { ...d.settings, ...(s.settings || {}) };
      if (![0, 1, 2, 3, 4, 5, 6].includes(st.weekStart)) st.weekStart = 0;
      if (![0, 1, 2].includes(st.bar)) st.bar = 0;
      return st;
    })(),
  };
}
/* Day types picked by hand under the old rolling cycle no longer line up with
   the weekdays. Drop the ones for today and later, once. Past days keep theirs. */
function migrateWeekMode() {
  if (S.settings.weekMode) return;
  const t = todayISO();
  for (const d of Object.keys(S.overrides)) if (d >= t) delete S.overrides[d];
  S.settings.weekMode = true;
  save();
}
function futureOverrides() {
  const t = todayISO();
  return Object.keys(S.overrides).filter((d) => d >= t);
}
function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return normalizeState(JSON.parse(raw));
  } catch (e) {
    console.warn("Could not read saved data", e);
  }
  return defaultState();
}
let saveFailed = false;
function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(S));
    saveFailed = false;
    if (typeof OD !== "undefined") OD.changed();
  } catch (e) {
    if (!saveFailed) toast("لم يتم الحفظ: مساحة التخزين في المتصفح ممتلئة");
    saveFailed = true;
  }
}

let S = loadState();
migrateWeekMode();
const ui = {
  tab: "today",
  date: todayISO(),
  lastToday: todayISO(),
  editing: false,
  sheetEx: null, // { id, name }
  prevType: null,
};

/* ---------------- Cycle logic ---------------- */
// The cycle is tied to the week: day 1 falls on settings.weekStart (Sunday by default),
// so Sunday is day 1, Thursday day 5 and so on, and today is always the real weekday.
function cycleDay(date) {
  return ((weekdayOf(date) - S.settings.weekStart + 7) % 7) + 1;
}
function dayLabel(date) {
  return `${WD_LONG[weekdayOf(date)]} ${fmtDayMonth.format(fromISO(date))}`;
}
function hasSets(date) {
  const log = S.logs[date];
  if (!log) return false;
  return Object.values(log.ex || {}).some((e) => e.sets && e.sets.length);
}
function scheduledType(date) {
  return SCHEDULE[cycleDay(date) - 1];
}
function typeFor(date) {
  if (S.overrides[date]) return S.overrides[date];
  if (hasSets(date) && S.logs[date].type) return S.logs[date].type;
  return scheduledType(date);
}
function cycleDates(date) {
  const start = addDays(date, -(cycleDay(date) - 1));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}
function nextTraining(from) {
  for (let i = 1; i <= 14; i++) {
    const d = addDays(from, i);
    const t = typeFor(d);
    if (t !== "rest") return { date: d, type: t, inDays: i };
  }
  return null;
}

/* ---------------- Log access ---------------- */
function exercisesFor(date, type) {
  const list = type === "rest" ? [] : (S.templates[type] || []).map((e) => ({ ...e }));
  const log = S.logs[date];
  if (log) {
    for (const [id, entry] of Object.entries(log.ex || {})) {
      if (!entry.sets?.length) continue;
      if (!list.some((e) => e.id === id)) list.push({ id, name: entry.name, orphan: true });
    }
  }
  return list;
}
function entryFor(date, id) {
  return S.logs[date]?.ex?.[id] || null;
}
function ensureEntry(date, ex) {
  if (!S.logs[date]) S.logs[date] = { type: typeFor(date), ex: {} };
  const log = S.logs[date];
  if (!log.type || log.type === "rest") log.type = typeFor(date) === "rest" ? log.type : typeFor(date);
  if (!log.ex[ex.id]) log.ex[ex.id] = { name: ex.name, sets: [] };
  log.ex[ex.id].name = ex.name;
  return log.ex[ex.id];
}
function pruneLog(date) {
  const log = S.logs[date];
  if (!log) return;
  for (const [id, e] of Object.entries(log.ex)) if (!e.sets?.length) delete log.ex[id];
  if (!Object.keys(log.ex).length) delete S.logs[date];
}
function lastSession(ex, before) {
  const key = norm(ex.name);
  const dates = Object.keys(S.logs)
    .filter((d) => d < before)
    .sort()
    .reverse();
  for (const d of dates) {
    const exs = S.logs[d].ex || {};
    let hit = exs[ex.id];
    if (!hit?.sets?.length) hit = Object.values(exs).find((e) => norm(e.name) === key && e.sets?.length);
    if (hit?.sets?.length) return { date: d, sets: hit.sets };
  }
  return null;
}
// Every earlier session of this exercise, newest first.
function sessionsOf(ex, before, limit = 60) {
  const key = norm(ex.name);
  const out = [];
  for (const d of Object.keys(S.logs).sort().reverse()) {
    if (d >= before) continue;
    const exs = S.logs[d].ex || {};
    let hit = exs[ex.id];
    if (!hit?.sets?.length) hit = Object.values(exs).find((e) => norm(e.name) === key && e.sets?.length);
    if (hit?.sets?.length) out.push({ date: d, sets: hit.sets });
    if (out.length >= limit) break;
  }
  return out;
}
function daySummary(date) {
  const log = S.logs[date];
  if (!log) return { ex: 0, sets: 0 };
  let ex = 0,
    sets = 0;
  for (const e of Object.values(log.ex)) {
    if (e.sets?.length) {
      ex++;
      sets += e.sets.length;
    }
  }
  return { ex, sets };
}

/* ---------------- Rendering ---------------- */
const app = $("#app");

function render() {
  document.querySelectorAll(".tab").forEach((t) => {
    if (t.dataset.tab === ui.tab) t.setAttribute("aria-current", "page");
    else t.removeAttribute("aria-current");
  });
  if (ui.tab === "today") renderToday();
  else if (ui.tab === "history") renderHistory();
  else if (ui.tab === "stats") renderStats();
  else renderSettings();
  // After a day swipe the new day slides in from the side the finger came from.
  if (ui.swipeIn) {
    const v = app.querySelector(".view");
    v.style.animation = "none";
    v.style.transform = `translateX(${-ui.swipeIn * 60}px)`;
    v.style.opacity = "0";
    v.getBoundingClientRect();
    v.style.transition = "transform 0.22s var(--ease-out), opacity 0.22s";
    v.style.transform = "";
    v.style.opacity = "";
    ui.swipeIn = 0;
  }
}

function relativeWord(date) {
  const n = diffDays(todayISO(), date);
  if (n === 0) return "اليوم";
  if (n === -1) return "أمس";
  if (n === 1) return "غدًا";
  return "";
}

function renderToday() {
  const d = ui.date;
  const type = typeFor(d);
  const cday = cycleDay(d);
  const isToday = d === todayISO();
  const rel = relativeWord(d);
  document.body.dataset.type = type;
  const animateWord = ui.prevType !== null && ui.prevType !== type;
  ui.prevType = type;

  const dates = cycleDates(d);
  const plates = dates
    .map((pd) => {
      const t = typeFor(pd);
      const dt = fromISO(pd);
      const cls = ["plate", pd === d ? "is-selected" : "", pd === todayISO() ? "is-today" : ""].join(" ");
      return `<button class="${cls}" data-t="${t}" data-action="pick" data-date="${pd}"
          aria-label="${esc(dayLabel(pd))}، ${TYPE_NAME[t]}${pd === todayISO() ? "، اليوم" : ""}" ${pd === d ? 'aria-current="date"' : ""}>
          <span class="plate-disc">${hasSets(pd) ? '<i class="plate-logged"></i>' : ""}</span>
          <span class="plate-label"><span class="wd">${WD_SHORT[dt.getDay()]}</span><span class="dn">${dt.getDate()}</span></span>
        </button>`;
    })
    .join("");

  let note = "";
  if (type === "rest") {
    const nx = nextTraining(d);
    if (nx) {
      const when = nx.inDays === 1 ? "غدًا" : `بعد ${countText(nx.inDays, "day")}`;
      note = `<p class="hero-note">يوم راحة. التمرين القادم <strong class="ltr">${TYPE_NAME[nx.type]}</strong> ${when}، يوم ${WD_LONG[weekdayOf(nx.date)]}.</p>`;
    }
  }

  const overridden = !!S.overrides[d];
  const exs = exercisesFor(d, type);
  const sum = daySummary(d);

  let body = "";
  if (type === "rest" && !exs.length) {
    body = `
      <div class="rest-panel">
        <h2>تريد تسجيل تمرين في هذا اليوم؟</h2>
        <p>اختر نوع التمرين وسيُحفظ لهذا اليوم فقط، دون أن يتغير جدولك.</p>
        <div class="row">
          <button class="btn-type a" data-action="set-type" data-type="anterior">Anterior</button>
          <button class="btn-type p" data-action="set-type" data-type="posterior">Posterior</button>
        </div>
      </div>`;
  } else {
    const summary = sum.sets
      ? `${countText(sum.sets, "set")} في ${countText(sum.ex, "ex")}`
      : isToday
        ? "لم تسجل أي مجموعة بعد"
        : "لا توجد مجموعات مسجلة";
    const importBanner =
      !S.settings.imported && !S.settings.hideImport && type !== "rest"
        ? `<div class="banner"><p>هذه قائمة تمارين مبدئية. <button class="link" data-action="import-xlsx">استورد ملف Excel</button> لتظهر تمارينك أنت، أو عدّل القائمة يدويًا.</p>
           <button class="x" data-action="hide-import" aria-label="إخفاء">${I.x}</button></div>`
        : "";
    body = `
      ${importBanner}
      <div class="session-head">
        <h2>التمارين</h2>
        <p>${summary}</p>
      </div>
      <ul class="cards">${exs.map((ex, i) => cardHTML(ex, i, exs.length, d, type)).join("")}</ul>
      ${ui.editing ? editFooter(type) : type !== "rest" ? `<div class="list-actions"><button class="btn btn-quiet" data-action="edit-on">${I.pen} تعديل قائمة التمارين</button></div>` : ""}
    `;
  }

  app.innerHTML = `
    <div class="view">
      ${installBanner()}
      ${isToday ? oneDriveBanner() + backupBanner() : ""}
      <header class="topbar">
        <div class="date-line">${rel ? `<strong>${rel}</strong>، ` : ""}${esc(dayLabel(d))}</div>
        ${isToday ? "" : `<button class="today-chip" data-action="go-today">العودة لليوم</button>`}
      </header>

      <section class="hero">
        <div class="cycle-meta">
          <span>اليوم <span class="num">${cday}</span> من 7</span>
          <button class="type-switch ${overridden ? "is-override" : ""}" data-action="type-menu">${I.swap} ${overridden ? "معدّل" : "تغيير"}</button>
        </div>
        <h1 class="type-word ${animateWord ? "swap" : ""}" data-t="${type}">${TYPE_NAME[type]}</h1>
        ${note}
      </section>

      <section class="bar" aria-label="أيام الدورة">
        <div class="bar-days">${plates}</div>
        <div class="cycle-nav">
          <button data-action="cycle" data-dir="-1">${I.chevR} الأسبوع السابق</button>
          <button data-action="cycle" data-dir="1">الأسبوع التالي ${I.chevL}</button>
        </div>
      </section>

      ${body}
    </div>`;
}

function cardHTML(ex, i, n, date, type) {
  const entry = entryFor(date, ex.id);
  const sets = entry?.sets || [];
  if (ui.editing && !ex.orphan) {
    return `<li class="card editing">
      <span class="card-name ltr">${esc(ex.name)}</span>
      <span class="edit-tools">
        <button class="icon-btn" data-action="ex-up" data-i="${i}" ${i === 0 ? "disabled" : ""} aria-label="تحريك للأعلى">${I.up}</button>
        <button class="icon-btn" data-action="ex-down" data-i="${i}" ${i >= (S.templates[type]?.length || 0) - 1 ? "disabled" : ""} aria-label="تحريك للأسفل">${I.down}</button>
        <button class="icon-btn" data-action="ex-rename" data-i="${i}" aria-label="تعديل الاسم">${I.pen}</button>
        <button class="icon-btn danger" data-action="ex-delete" data-i="${i}" aria-label="حذف">${I.trash}</button>
      </span>
    </li>`;
  }
  let detail;
  if (sets.length) {
    detail = sets.map(chipHTML).join("");
  } else {
    const last = lastSession(ex, date);
    if (last) {
      const top = Math.max(...last.sets.map((s) => s.w || 0));
      detail = `<span class="card-hint">آخر مرة ${countText(last.sets.length, "set")}${top ? `، حتى <span class="num">${fmtW(top)}</span> ${unitLabel()}` : ""}</span>`;
    } else {
      detail = `<span class="card-hint">اضغط لتسجيل المجموعات</span>`;
    }
  }
  return `<li><button class="card ${sets.length ? "has-sets" : ""}" data-action="open-ex" data-id="${esc(ex.id)}">
      <span class="card-name ltr">${esc(ex.name)}</span>
      <span class="card-count"><span class="num">${sets.length}</span><small>${setWord(sets.length)}</small></span>
      ${S.notes[ex.id] ? `<span class="card-note">${esc(S.notes[ex.id])}</span>` : ""}
      <span class="card-detail">${detail}</span>
    </button></li>`;
}

function editFooter(type) {
  return `
    <form class="add-row" data-form="add-ex">
      <input class="text-input ltr" name="name" placeholder="اسم تمرين جديد" autocomplete="off" autocapitalize="words" enterkeyhint="done" aria-label="اسم تمرين جديد" />
      <button class="btn btn-ghost" type="submit">${I.plus} إضافة</button>
    </form>
    <p class="card-hint" style="margin:10px 2px 0">التعديل يخص قائمة <span class="ltr">${TYPE_NAME[type]}</span>. سجلك السابق يبقى كما هو.</p>
    <div class="list-actions"><button class="btn btn-primary btn-block" data-action="edit-off">تم</button></div>`;
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
}
function installBanner() {
  if (S.settings.hideInstall || isStandalone() || !isIOS()) return "";
  return `<div class="banner" style="margin:0 0 14px"><p>ثبّته كتطبيق: اضغط ${I.share} مشاركة ثم «إضافة إلى الشاشة الرئيسية».</p>
    <button class="x" data-action="hide-install" aria-label="إخفاء">${I.x}</button></div>`;
}

/* ---------------- History ---------------- */
function renderHistory() {
  document.body.dataset.type = "rest";
  ui.prevType = null;
  const dates = Object.keys(S.logs)
    .filter(hasSets)
    .sort()
    .reverse();
  if (!dates.length) {
    app.innerHTML = `<div class="view">
      <h1 class="page-title">السجل</h1>
      <div class="empty-state"><h2>لا يوجد سجل بعد</h2><p>كل مجموعة تسجلها من شاشة التمرين تظهر هنا مع تاريخها.</p>
      <button class="btn btn-ghost" data-action="tab" data-tab="today">ابدأ تمرين اليوم</button></div></div>`;
    return;
  }
  let html = "";
  let group = null;
  let totalSets = 0;
  for (const d of dates) {
    const dt = fromISO(d);
    const m = fmtMonthYear.format(dt);
    if (m !== group) {
      if (group !== null) html += "</ul>";
      html += `<h2 class="month">${esc(m)}</h2><ul class="hist">`;
      group = m;
    }
    const t = S.logs[d].type || typeFor(d);
    const sum = daySummary(d);
    totalSets += sum.sets;
    html += `<li><button class="hist-item" data-action="open-date" data-date="${d}">
        <span class="hist-date"><span class="num">${dt.getDate()}</span><small>${WD_SHORT[dt.getDay()]}</small></span>
        <span class="hist-main"><span class="t ${TYPE_CLS[t] || ""}">${TYPE_NAME[t] || ""}</span>
          <span class="s">${countText(sum.ex, "ex")}، ${countText(sum.sets, "set")}</span></span>
        ${I.chevL}
      </button></li>`;
  }
  html += "</ul>";
  app.innerHTML = `<div class="view">
    <h1 class="page-title">السجل</h1>
    <p class="page-sub">أيام التمرين المسجلة: ${dates.length}. اضغط أي يوم لترى أوزانه أو تعدلها.</p>
    ${html}</div>`;
}

/* ---------------- Settings ---------------- */
function renderSettings() {
  document.body.dataset.type = "rest";
  ui.prevType = null;
  // Sunday..Saturday; each button shows the weekday and, as a colour bar, the type it gets now.
  const ws = S.settings.weekStart;
  const days = WD_SHORT.map((name, wd) => {
    const t = SCHEDULE[(wd - ws + 7) % 7];
    return `<button data-action="set-weekstart" data-n="${wd}" aria-pressed="${ws === wd}" aria-label="تبدأ الدورة يوم ${WD_LONG[wd]}">
      <span class="wd-name">${name}</span><span class="bar-mini ${TYPE_CLS[t]}"></span></button>`;
  }).join("");
  const steps = [1, 2.5, 5]
    .map((s) => `<button data-action="set-step" data-v="${s}" aria-pressed="${S.settings.step === s}">${s}</button>`)
    .join("");
  const bars = BARS[S.settings.unit === "lb" ? "lb" : "kg"]
    .map((v, i) => `<button data-action="set-bar" data-v="${i}" aria-pressed="${S.settings.bar === i}">${v}</button>`)
    .join("");
  const fo = futureOverrides().length;
  const units = [
    ["kg", "KG"],
    ["lb", "LB"],
  ]
    .map(([v, l]) => `<button data-action="set-unit" data-v="${v}" aria-pressed="${S.settings.unit === v}">${l}</button>`)
    .join("");
  const nA = S.templates.anterior.length;
  const nP = S.templates.posterior.length;
  const rests = [60, 90, 120, 180]
    .map((v) => `<button data-action="set-rest" data-v="${v}" aria-pressed="${S.settings.rest === v}">${fmtClock(v)}</button>`)
    .join("");
  const seg = (action, on, labels) =>
    labels
      .map(([v, l]) => `<button data-action="${action}" data-v="${v}" aria-pressed="${on === (v === "1")}">${l}</button>`)
      .join("");

  app.innerHTML = `<div class="view">
    <h1 class="page-title">الإعدادات</h1>

    <section class="group">
      <h2>الدورة</h2>
      <div class="panel">
        <p class="label">أول يوم في الدورة</p>
        <p>الترتيب ثابت ويتكرر كل أسبوع: <span class="ltr">Anterior</span>، <span class="ltr">Posterior</span>، راحة، <span class="ltr">Anterior</span>، <span class="ltr">Posterior</span>، راحة، راحة. اختر اليوم اللي تبدأ فيه، والألوان تبين نوع كل يوم.</p>
        <div class="day-picker">${days}</div>
        ${
          fo
            ? `<div class="status-line" style="margin-top:12px"><i class="warn"></i>غيّرت يدويًا نوع ${countText(fo, "day")} من الأيام الجاية، فما تمشي على الجدول</div>
        <button class="btn btn-ghost btn-block" style="margin-top:10px" data-action="reset-overrides">رجّعها للجدول</button>`
            : ""
        }
      </div>
    </section>

    <section class="group">
      <h2>التمارين</h2>
      <div class="panel">
        <p class="label">استيراد من ملف Excel</p>
        <p>اختر ملف التمارين وسيوزعها التطبيق على <span class="ltr">Anterior</span> و<span class="ltr">Posterior</span>، وتراجعها قبل اعتمادها.</p>
        <button class="btn btn-ghost btn-block" data-action="import-xlsx">اختيار ملف Excel</button>
        <div class="status-line"><i class="${S.settings.imported ? "" : "warn"}"></i>${
          S.settings.imported
            ? `آخر استيراد: <span class="ltr">${esc(S.settings.imported)}</span>`
            : "القائمة الحالية مبدئية ولم يُستورد ملف بعد"
        }</div>
        <div class="status-line" style="margin-top:6px"><span class="ltr">Anterior</span> ${countText(nA, "ex")}، <span class="ltr">Posterior</span> ${countText(nP, "ex")}</div>
      </div>
    </section>

    <section class="group">
      <h2>إدخال الوزن</h2>
      <div class="panel">
        <p class="label">مقدار الزيادة عند الضغط على + أو −</p>
        <div class="seg-wide" style="margin-top:10px">${steps}</div>
      </div>
      <div class="panel">
        <p class="label">وحدة الوزن</p>
        <div class="seg-wide" style="margin-top:10px">${units}</div>
      </div>
      <div class="panel">
        <p class="label">وزن البار في حاسبة الأقراص</p>
        <div class="seg-wide num-seg" style="margin-top:10px">${bars}</div>
      </div>
    </section>

    <section class="group">
      <h2>أثناء التمرين</h2>
      <div class="panel">
        <p class="label">مدة الراحة بين المجموعات</p>
        <div class="seg-wide num-seg" style="margin-top:10px">${rests}</div>
      </div>
      <div class="panel">
        <p class="label">مؤقت الراحة</p>
        <p>في الوضع التلقائي يبدأ العد كل ما أضفت مجموعة. وتقدر تشغله بنفسك من زر المؤقت في شاشة التمرين.</p>
        <div class="seg-wide" style="margin-top:10px">${seg("set-autorest", S.settings.autoRest, [
          ["1", "تلقائي"],
          ["0", "يدوي"],
        ])}</div>
      </div>
      ${
        "wakeLock" in navigator
          ? `<div class="panel">
        <p class="label">إبقاء الشاشة شغالة</p>
        <p>ما تنطفي الشاشة وشاشة التمرين مفتوحة أو المؤقت شغال.</p>
        <div class="seg-wide" style="margin-top:10px">${seg("set-awake", S.settings.keepAwake, [
          ["1", "تشغيل"],
          ["0", "إيقاف"],
        ])}</div>
      </div>`
          : ""
      }
    </section>

    <section class="group">
      <h2>بياناتك</h2>
      ${oneDrivePanel()}
      <div class="panel">
        <p>تُحفظ كل مجموعة على هذا الجهاز لحظة تسجيلها، وتبقى بعد إغلاق التطبيق. احتفظ بنسخة احتياطية إذا كنت ستغير جوالك.</p>
        <div class="btn-stack">
          <button class="btn btn-ghost" data-action="backup">تنزيل نسخة احتياطية</button>
          <button class="btn btn-ghost" data-action="export-xlsx">تصدير السجل إلى Excel</button>
          <button class="btn btn-ghost" data-action="restore">استعادة من نسخة احتياطية</button>
          <button class="btn btn-danger" data-action="wipe">حذف كل البيانات</button>
        </div>
        <div class="status-line"><i class="${backupAgeDays() !== null && backupAgeDays() < BACKUP_EVERY_DAYS ? "" : "warn"}"></i>${
          backupAgeDays() === null
            ? "ما نزّلت نسخة احتياطية للحين"
            : backupAgeDays() === 0
              ? "آخر نسخة احتياطية: اليوم"
              : `آخر نسخة احتياطية: قبل ${countText(backupAgeDays(), "day")}`
        }</div>
        <div class="status-line" id="persist-status" style="margin-top:6px"><i class="warn"></i>جارٍ التحقق من التخزين…</div>
      </div>
    </section>

    <p class="foot-note">Iron Log، الإصدار ${APP_VERSION}</p>
  </div>`;
  updatePersistStatus();
}

function oneDrivePanel() {
  const o = OD.state;
  const linked = !!o.refresh;
  const status = o.expired
    ? "انتهت الجلسة، سجّل دخولك من جديد"
    : o.error
      ? o.error
      : linked && o.lastSync
        ? `آخر تحديث: ${dayLabel(toISO(new Date(o.lastSync)))} ${pad(new Date(o.lastSync).getHours())}:${pad(new Date(o.lastSync).getMinutes())}`
        : linked
          ? "مربوط، ولم يُرفع الملف بعد"
          : "غير مربوط";
  return `<div class="panel">
        <p class="label">ملف Excel في OneDrive</p>
        <p>يتحدث تلقائيًا بعد كل تمرين. تلقاه في OneDrive داخل مجلد <span class="ltr">Apps</span> باسم <span class="ltr">IronLog.xlsx</span>. الملف للقراءة والتحليل، وأي تعديل تكتبه فيه يدويًا يُستبدل.</p>
        ${
          linked
            ? `<div class="btn-stack"><button class="btn btn-ghost" data-action="od-sync">حدّث الملف الآن</button>
               <button class="btn btn-ghost" data-action="od-out">فصل OneDrive</button></div>`
            : `<input class="text-input ltr od-id" value="${esc(o.clientId || "")}" placeholder="Client ID" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="معرّف التطبيق Client ID" />
               <p style="margin-top:8px">رابط الرجوع المطلوب في التسجيل:<br /><span class="ltr od-uri">${esc(OD.redirectUri())}</span></p>
               <button class="btn btn-primary btn-block" data-action="od-in">ربط OneDrive</button>`
        }
        <div class="status-line" style="margin-top:12px"><i class="${linked && !o.error ? "" : "warn"}"></i>${status}</div>
      </div>`;
}
function oneDriveBanner() {
  if (!OD.state.expired) return "";
  return `<div class="banner" style="margin:0 0 14px"><p>ملف Excel في OneDrive متأخر. <button class="link" data-action="od-in">سجّل دخولك</button> عشان يتحدث.</p></div>`;
}

async function updatePersistStatus() {
  const el = $("#persist-status");
  if (!el) return;
  let persisted = false;
  try {
    persisted = (await navigator.storage?.persisted?.()) || false;
  } catch (e) {}
  const standalone = isStandalone();
  if (persisted || standalone) {
    el.innerHTML = `<i></i>التخزين دائم على هذا الجهاز`;
  } else {
    el.innerHTML = `<i class="warn"></i>البيانات محفوظة. ثبّت التطبيق على الشاشة الرئيسية لحفظ أطول مدى`;
  }
}

/* ---------------- Sheet: log one exercise ---------------- */
const sheet = $("#sheet");
const scrim = $("#scrim");

function findExercise(id) {
  const type = typeFor(ui.date);
  return exercisesFor(ui.date, type).find((e) => e.id === id);
}

function openSheet(id) {
  const ex = findExercise(id);
  if (!ex) return;
  ui.sheetEx = { id: ex.id, name: ex.name };
  renderSheet();
  sheet.hidden = false;
  document.documentElement.style.overflow = "hidden";
  requestAnimationFrame(() => {
    sheet.classList.add("open");
    scrim.classList.add("open");
    placeRest();
  });
  keepAwake();
}
function closeSheet() {
  if (!ui.sheetEx) return;
  pruneLog(ui.date);
  save();
  ui.sheetEx = null;
  OD.sync();
  sheet.classList.remove("open");
  scrim.classList.remove("open");
  document.documentElement.style.overflow = "";
  $("#toast").classList.remove("above-sheet");
  setTimeout(() => {
    if (!ui.sheetEx) sheet.hidden = true;
  }, 420);
  if (pendingReload) return location.reload();
  placeRest();
  keepAwake();
  render();
}

function currentSets() {
  return entryFor(ui.date, ui.sheetEx.id)?.sets || [];
}

function renderSheet(newIndex = -1) {
  const ex = ui.sheetEx;
  const d = ui.date;
  const type = typeFor(d);
  const last = lastSession(ex, d);
  const sets = currentSets();
  const [rMin, rMax] = rangeFor(ex.id);

  const noteHTML = `<label class="note">${I.pen}<span class="sr-only">ملاحظة التمرين</span>
      <input class="note-in" type="text" maxlength="120" enterkeyhint="done" autocomplete="off"
        value="${esc(S.notes[ex.id] || "")}" placeholder="ملاحظة، مثل رقم المقعد أو المسكة" /></label>`;

  const lastHTML = last
    ? `<div class="last-time"><span>آخر مرة، ${dayLabel(last.date)}:</span>${last.sets.map(chipHTML).join("")}</div>`
    : "";

  const rangeHTML = `<div class="range">
      <span class="range-label">نطاق العدات المستهدف</span>
      <span class="range-in ltr">
        <input class="rng" data-b="0" type="text" inputmode="numeric" autocomplete="off" value="${rMin ?? ""}" placeholder="–" aria-label="أقل عدد عدات" />
        <i aria-hidden="true">–</i>
        <input class="rng" data-b="1" type="text" inputmode="numeric" autocomplete="off" value="${rMax ?? ""}" placeholder="–" aria-label="أعلى عدد عدات" />
      </span>
    </div>`;

  const setsHTML = sets.length
    ? `<ol class="sets">${sets.map((s, i) => setRowHTML(s, i, last, sets, i === newIndex)).join("")}</ol>`
    : `<div class="sets-empty"><span class="num">0</span>أضف أول مجموعة وسجل وزنها وعداتها.${
        last
          ? `<button class="btn btn-ghost copy-last" data-action="copy-last">${I.copy} نفس آخر مرة، ${countText(last.sets.length, "set")}</button>`
          : ""
      }</div>`;

  sheet.innerHTML = `
    <div class="sheet-grip" aria-hidden="true"></div>
    <header class="sheet-head">
      <h2 id="sheet-title" class="ltr">${esc(ex.name)}</h2>
      <button class="sheet-close" data-action="close-sheet">تم</button>
      <div class="sub"><i class="type-dot"></i><span><span class="ltr">${TYPE_NAME[type]}</span>، ${dayLabel(d)}</span></div>
    </header>
    <div class="sheet-body" id="sheet-body">
      ${noteHTML}
      ${lastHTML}
      <div id="progress-wrap">${progressHTML(last)}</div>
      ${historyHTML(ex, d)}
      ${rangeHTML}
      ${setsHTML}
      <p class="range-hint" id="range-hint" hidden></p>
      ${platesHTML()}
    </div>
    <footer class="sheet-foot">
      <button class="btn btn-primary add-set" data-action="add-set">${I.plus} أضف مجموعة</button>
      <button class="btn btn-ghost rest-btn" data-action="rest-start" aria-label="ابدأ مؤقت الراحة، ${fmtClock(S.settings.rest)}">${I.timer}<span class="num">${fmtClock(S.settings.rest)}</span></button>
    </footer>`;
  updateRangeHint();
  placeRest();
}

// All earlier sessions, folded away under the "last time" box (shown when there are 2 or more).
function historyHTML(ex, d) {
  const all = sessionsOf(ex, d);
  if (all.length < 2) return "";
  const rows = all
    .map((x) => `<li><span class="h-date">${esc(dayLabel(x.date))}</span><span class="h-sets">${x.sets.map(chipHTML).join("")}</span></li>`)
    .join("");
  return `<details class="ex-hist"><summary>كل الجلسات السابقة <span class="num">${all.length}</span></summary><ol>${rows}</ol></details>`;
}

function copyLast() {
  const ex = ui.sheetEx;
  const last = lastSession(ex, ui.date);
  if (!last) return;
  const entry = ensureEntry(ui.date, ex);
  entry.sets = last.sets.map((s) => (s.t === "w" ? { w: s.w ?? null, r: s.r ?? null, t: "w" } : { w: s.w ?? null, r: s.r ?? null }));
  save();
  haptic();
  renderSheet();
  const date = ui.date;
  toast(`نسخت ${countText(entry.sets.length, "set")} من آخر مرة`, () => {
    const e = entryFor(date, ex.id);
    if (e) e.sets = [];
    pruneLog(date);
    save();
    if (ui.sheetEx?.id === ex.id) renderSheet();
    else render();
  });
}

/* rep range per exercise: S.ranges[exId] = [min, max] */
function rangeFor(id) {
  const r = S.ranges[id];
  return Array.isArray(r) ? r : [null, null];
}
function updateRangeHint() {
  const el = $("#range-hint");
  if (!el || !ui.sheetEx) return;
  const [, max] = rangeFor(ui.sheetEx.id);
  const sets = currentSets();
  const lastR = sets[sets.length - 1]?.r;
  if (max && lastR != null && lastR >= max) {
    el.textContent = `وصلت ${lastR} عدة في آخر مجموعة، وهذا أعلى النطاق. جرّب وزنًا أعلى في الجلسة الجاية.`;
    el.hidden = false;
  } else el.hidden = true;
}

function placeholderFor(i, last, sets) {
  const s = suggestedWeight(i, sets, last);
  return s != null ? fmtW(s) : "0";
}
function repsPlaceholder(i, last, sets) {
  const s = suggestedReps(i, sets, last);
  return s != null ? String(s) : "0";
}

function stepperHTML(k, i, value, ph) {
  const isR = k === "r";
  const what = isR ? "العدات" : "الوزن";
  return `<div class="stepper ${isR ? "stepper-r" : ""}">
      <button class="step" data-action="step" data-k="${k}" data-i="${i}" data-dir="-1" aria-label="إنقاص ${what}">${I.minus}</button>
      <label class="w-field">
        <span class="sr-only">${isR ? "عدات" : "وزن"} المجموعة ${i + 1}</span>
        <input class="w-input" data-k="${k}" data-i="${i}" type="text" inputmode="${isR ? "numeric" : "decimal"}" enterkeyhint="done" autocomplete="off"
          value="${isR ? fmtR(value) : fmtW(value)}" placeholder="${ph}" />
        <span class="w-unit">${isR ? "عدة" : unitLabel()}</span>
      </label>
      <button class="step" data-action="step" data-k="${k}" data-i="${i}" data-dir="1" aria-label="زيادة ${what}">${I.plus}</button>
    </div>`;
}

function setRowHTML(s, i, last, sets, isNew) {
  return `<li class="set ${isNew ? "is-new" : ""}" data-i="${i}">
    <button class="set-no ${s.t === "w" ? "is-warm" : ""}" data-action="set-warm" data-i="${i}" aria-pressed="${s.t === "w"}"
      aria-label="المجموعة ${i + 1}${s.t === "w" ? "، إحماء" : ""}. اضغط لتعليمها إحماء أو إلغاء ذلك">${s.t === "w" ? "إحماء" : i + 1}</button>
    <div class="set-fields">
      ${stepperHTML("w", i, s.w, placeholderFor(i, last, sets))}
      ${stepperHTML("r", i, s.r, repsPlaceholder(i, last, sets))}
    </div>
    <button class="icon-btn danger" data-action="del-set" data-i="${i}" aria-label="حذف المجموعة ${i + 1}">${I.trash}</button>
  </li>`;
}

function addSet() {
  const ex = ui.sheetEx;
  const entry = ensureEntry(ui.date, ex);
  const i = entry.sets.length;
  const last = lastSession(ex, ui.date);
  const w = entry.sets[i - 1]?.w ?? bumped(last?.sets?.[i]?.w != null ? last.sets[i] : last?.sets?.[last.sets.length - 1], last);
  const r = entry.sets[i - 1]?.r ?? last?.sets?.[i]?.r ?? last?.sets?.[last.sets.length - 1]?.r ?? null;
  entry.sets.push({ w, r });
  save();
  haptic();
  // Logging a set usually means it was just done, so the rest starts now.
  if (S.settings.autoRest) startRest();
  renderSheet(i);
  const body = $("#sheet-body");
  body.scrollTo({ top: body.scrollHeight, behavior: "smooth" });
}

function deleteSet(i) {
  const entry = entryFor(ui.date, ui.sheetEx.id);
  if (!entry) return;
  const row = sheet.querySelector(`.set[data-i="${i}"]`);
  const removed = entry.sets.splice(i, 1)[0];
  save();
  const date = ui.date;
  const exRef = { ...ui.sheetEx };
  const finish = () => {
    if (ui.sheetEx) renderSheet();
  };
  if (row) {
    row.classList.add("leaving");
    setTimeout(finish, 220);
  } else finish();
  toast(`حُذفت المجموعة ${i + 1}`, () => {
    const e = ensureEntry(date, exRef);
    e.sets.splice(Math.min(i, e.sets.length), 0, removed);
    save();
    if (ui.sheetEx && ui.sheetEx.id === exRef.id && ui.date === date) renderSheet(i);
    else render();
  });
}

/* Double progression: when every working set last time reached the top of the
   rep range, the weight suggestions go up by one step. */
function progressStep(last) {
  const max = ui.sheetEx ? rangeFor(ui.sheetEx.id)[1] : null;
  if (!max || !last) return 0;
  const work = last.sets.filter((s) => s.t !== "w" && s.w != null);
  return work.length && work.every((s) => (s.r ?? 0) >= max) ? S.settings.step : 0;
}
// A warm-up set from last time keeps its weight; only working sets go up.
function bumped(src, last) {
  if (src?.w == null) return null;
  return src.t === "w" ? src.w : Math.round((src.w + progressStep(last)) * 100) / 100;
}
function progressHTML(last) {
  const step = progressStep(last);
  if (!step) return "";
  const top = Math.max(...last.sets.filter((s) => s.t !== "w" && s.w != null).map((s) => s.w));
  return `<p class="progress-tip" id="progress-tip">${I.up}<span>المرة الماضية وصلت أعلى النطاق في كل المجموعات، فرفعت الأوزان المقترحة ${fmtW(step)} ${unitLabel()}. الأثقل صار <b class="num">${fmtW(top + step)}</b>.</span></p>`;
}

/* Plate calculator: what goes on each side of the bar for a given weight. */
const BARS = { kg: [20, 15, 10], lb: [45, 35, 25] };
const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] };
function barWeight() {
  return BARS[S.settings.unit === "lb" ? "lb" : "kg"][S.settings.bar] ?? 20;
}
function platesFor(total) {
  const bar = barWeight();
  if (total == null || total <= 0) return null;
  if (total <= bar) return { bar, plates: [], rest: 0 };
  let side = Math.round(((total - bar) / 2) * 1000) / 1000;
  const plates = [];
  for (const p of PLATES[S.settings.unit === "lb" ? "lb" : "kg"]) {
    while (side >= p - 1e-9) {
      plates.push(p);
      side = Math.round((side - p) * 1000) / 1000;
    }
  }
  return { bar, plates, rest: side };
}
function platesWeight() {
  const sets = currentSets();
  const last = lastSession(ui.sheetEx, ui.date);
  for (let i = sets.length - 1; i >= 0; i--) if (sets[i].w != null) return sets[i].w;
  return suggestedWeight(sets.length, sets, last);
}
function platesInner() {
  const w = platesWeight();
  const r = platesFor(w);
  if (!r) return `<p class="plates-none">اكتب وزن المجموعة وتطلع لك الأقراص هنا.</p>`;
  const u = unitLabel();
  const head = `<p class="plates-for">لوزن <b class="num">${fmtW(w)}</b> ${u}، على بار ${fmtW(r.bar)}:</p>`;
  if (!r.plates.length) return head + `<p class="plates-none">البار لحاله، بدون أقراص.</p>`;
  const discs = r.plates
    .map((p) => `<span class="disc" style="--h:${Math.round(34 + (p / PLATES[S.settings.unit === "lb" ? "lb" : "kg"][0]) * 30)}px"><span class="num">${fmtW(p)}</span></span>`)
    .join("");
  const extra = r.rest > 0 ? `<p class="plates-none">يبقى ${fmtW(r.rest)} ${u} في كل جهة ما له قرص.</p>` : "";
  return head + `<div class="plates-row" aria-label="في كل جهة: ${r.plates.map(fmtW).join(" و")}">${discs}<span class="plates-side">كل جهة</span></div>` + extra;
}
function platesHTML() {
  return `<details class="ex-hist plates" id="plates"${ui.platesOpen ? " open" : ""}><summary>حاسبة الأقراص</summary><div class="plates-body" id="plates-body">${platesInner()}</div></details>`;
}
function updatePlates() {
  const el = $("#plates-body");
  if (el) el.innerHTML = platesInner();
}

// Suggestions for an empty field: same set last session, else the set before it (reps also fall back to the range minimum).
function suggestedWeight(i, sets, last) {
  return bumped(last?.sets?.[i], last) ?? sets[i - 1]?.w ?? null;
}
function suggestedReps(i, sets, last) {
  return last?.sets?.[i]?.r ?? sets[i - 1]?.r ?? rangeFor(ui.sheetEx?.id)[0] ?? null;
}

function stepSet(i, dir, k = "w") {
  const entry = ensureEntry(ui.date, ui.sheetEx);
  const set = entry.sets[i];
  if (!set) return;
  const isR = k === "r";
  const step = isR ? 1 : Number(S.settings.step) || 2.5;
  const cur = set[k];
  let v;
  if (cur == null) {
    // first tap on an empty field accepts the suggestion; with no suggestion it starts from one step
    const last = lastSession(ui.sheetEx, ui.date);
    const ref = isR ? suggestedReps(i, entry.sets, last) : suggestedWeight(i, entry.sets, last);
    v = ref ? ref : dir > 0 ? step : 0;
  } else {
    v = cur + dir * step;
  }
  set[k] = isR ? Math.max(0, Math.round(v)) : Math.max(0, Math.round(v * 100) / 100);
  save();
  const input = sheet.querySelector(`.w-input[data-k="${k}"][data-i="${i}"]`);
  if (input) input.value = isR ? fmtR(set[k]) : fmtW(set[k]);
  refreshPlaceholders();
}

function refreshPlaceholders() {
  if (!ui.sheetEx) return;
  const sets = currentSets();
  const last = lastSession(ui.sheetEx, ui.date);
  sheet.querySelectorAll(".w-input").forEach((inp) => {
    const i = Number(inp.dataset.i);
    inp.placeholder = inp.dataset.k === "r" ? repsPlaceholder(i, last, sets) : placeholderFor(i, last, sets);
  });
  updateRangeHint();
  updatePlates();
  const pw = $("#progress-wrap");
  if (pw) pw.innerHTML = progressHTML(last);
}

/* ---------------- Modal ---------------- */
const modal = $("#modal");
let modalActions = {};
function openModal(html, actions = {}, foot = "") {
  modalActions = actions;
  $("#toast").classList.remove("show");
  modal.innerHTML = `<div class="modal-body">${html}</div>${foot ? `<div class="modal-foot">${foot}</div>` : ""}`;
  modal.hidden = false;
  requestAnimationFrame(() => {
    modal.classList.add("open");
    scrim.classList.add("open");
  });
}
function closeModal() {
  modal.classList.remove("open");
  if (!ui.sheetEx) scrim.classList.remove("open");
  setTimeout(() => {
    if (!modal.classList.contains("open")) modal.hidden = true;
  }, 380);
}
function confirmModal({ title, text, ok, danger }, onOk) {
  openModal(
    `<h2>${title}</h2><p>${text}</p>`,
    {
      ok: () => {
        closeModal();
        onOk();
      },
      cancel: closeModal,
    },
    `<button class="btn btn-ghost" data-maction="cancel">إلغاء</button>
     <button class="btn ${danger ? "btn-danger" : "btn-primary"}" data-maction="ok">${ok}</button>`
  );
}

function typeMenu() {
  const d = ui.date;
  const current = typeFor(d);
  const sched = scheduledType(d);
  const opts = ["anterior", "posterior", "rest"]
    .map((t) => {
      const sw = t === "anterior" ? "var(--red)" : t === "posterior" ? "var(--blue)" : "#4a4b50";
      return `<button class="choice ${current === t ? "is-on" : ""}" data-maction="pick" data-type="${t}">
        <span class="sw" style="background:${sw}"></span><span class="ltr">${TYPE_NAME[t]}</span>
        ${t === sched ? "<small>حسب الجدول</small>" : ""}</button>`;
    })
    .join("");
  openModal(
    `<h2>نوع تمرين ${dayLabel(d)}</h2>
     <p>التغيير يخص هذا اليوم فقط. جدول الأيام السبعة يبقى كما هو.</p>
     <div class="choice-list">${opts}</div>`,
    {
      pick: (el) => {
        setDayType(d, el.dataset.type);
        closeModal();
      },
      cancel: closeModal,
    },
    `<button class="btn btn-ghost" data-maction="cancel">إغلاق</button>`
  );
}

function setDayType(date, type) {
  if (type === scheduledType(date)) delete S.overrides[date];
  else S.overrides[date] = type;
  if (S.logs[date] && type !== "rest") S.logs[date].type = type;
  save();
  render();
}

function renameExercise(i) {
  const type = typeFor(ui.date);
  const ex = S.templates[type][i];
  if (!ex) return;
  openModal(
    `<h2>تعديل اسم التمرين</h2>
     <form data-form="rename"><input class="text-input ltr" name="name" value="${esc(ex.name)}" autocomplete="off" style="width:100%" aria-label="اسم التمرين" /></form>`,
    {
      save: () => {
        const v = modal.querySelector("input").value.trim();
        if (v) {
          ex.name = v;
          save();
        }
        closeModal();
        render();
      },
      cancel: closeModal,
    },
    `<button class="btn btn-ghost" data-maction="cancel">إلغاء</button><button class="btn btn-primary" data-maction="save">حفظ</button>`
  );
  setTimeout(() => modal.querySelector("input")?.focus(), 350);
}

/* ---------------- Toast ---------------- */
let toastTimer;
function toast(msg, undo) {
  const t = $("#toast");
  t.querySelector("span").textContent = msg;
  const b = t.querySelector("button");
  b.hidden = !undo;
  b.onclick = () => {
    t.classList.remove("show");
    undo && undo();
  };
  t.classList.toggle("above-sheet", !!ui.sheetEx);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), undo ? 5000 : 2600);
}

/* ---------------- Excel import ---------------- */
let xlsxLoading;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve();
  if (!xlsxLoading) {
    xlsxLoading = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "vendor/xlsx.full.min.js";
      s.onload = res;
      s.onerror = () => {
        xlsxLoading = null;
        rej(new Error("load"));
      };
      document.head.appendChild(s);
    });
  }
  return xlsxLoading;
}

const A_RE = /anterior|أمامي|امامي|الأمامي|الامامي/i;
const P_RE = /posterior|خلفي|الخلفي/i;
// "Day 4" / "اليوم 4" alone maps to that step of the cycle
const DAY_N_RE = /^(day|اليوم|يوم)\s*[-:]?\s*([1-7١-٧])(\s|$|[-:–])/i;
const REST_RE = /^(rest|off|راحة|راحه)\b/i;
const STOP = new Set(
  [
    "exercise", "exercises", "set", "sets", "reps", "rep", "weight", "weights", "kg", "lb", "notes", "note", "day", "week",
    "date", "rpe", "rir", "tempo", "load", "total", "name", "التمرين", "التمارين", "تمرين", "تمارين", "المجموعات",
    "مجموعات", "المجموعة", "التكرار", "التكرارات", "تكرار", "عدد", "الوزن", "وزن", "ملاحظات", "ملاحظة", "اليوم",
    "الأسبوع", "الاسبوع", "التاريخ", "الجولات", "الشهر", "النوع", "اسم التمرين",
  ].map(norm)
);

function headerType(text) {
  const t = String(text).trim();
  if (!t || t.length > 48) return null;
  if (A_RE.test(t)) return "anterior";
  if (P_RE.test(t)) return "posterior";
  const dm = t.match(DAY_N_RE);
  if (dm) return SCHEDULE[Number(dm[2].replace(/[١-٧]/, (d) => "٠١٢٣٤٥٦٧".indexOf(d))) - 1];
  if (REST_RE.test(t)) return "rest";
  return null;
}
function isCandidate(text) {
  const t = String(text).trim();
  if (t.length < 2 || t.length > 60) return false;
  if (!/[A-Za-z؀-ۿ]/.test(t)) return false;
  if (/^[\d\s.,x×*\-/:%()]+$/i.test(t)) return false;
  if (/^\d+\s*(x|×|\*)\s*\d+/i.test(t)) return false;
  if (STOP.has(norm(t))) return false;
  if (/^(week|day|الأسبوع|الاسبوع|اليوم|يوم|أسبوع|اسبوع)\s*\d+$/i.test(t)) return false;
  if (/^(sets?|reps?|weight|kg|lbs?)\b/i.test(t)) return false;
  // column headers such as «العدات (جولة 1)» or «الوزن (كغ)»
  if (/العدات|العدد|عدات|جولة|الجولة|الوزن|كغ|ملاحظات|التكرار|المجموعات|round|notes/i.test(t)) return false;
  return true;
}

function extractExercises(wb) {
  const found = { anterior: [], posterior: [], none: [] };
  const seen = new Set();
  const push = (name, type) => {
    const key = norm(name);
    if (seen.has(key)) return;
    seen.add(key);
    (found[type] || found.none).push(name.trim().replace(/\s+/g, " "));
  };

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false, blankrows: true });
    const sheetType = headerType(sheetName);
    const hdr = new Map(); // "r,c" -> type
    rows.forEach((row, r) =>
      row.forEach((cell, c) => {
        const t = headerType(cell);
        if (t) hdr.set(`${r},${c}`, t);
      })
    );
    const rowTypes = (r) => {
      const ts = new Set();
      rows[r]?.forEach((_, c) => {
        const t = hdr.get(`${r},${c}`);
        if (t) ts.add(t);
      });
      return [...ts];
    };

    rows.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (hdr.has(`${r},${c}`) || !isCandidate(cell)) return;
        let type = null;
        // 1) a single day label in the same row (row layout: "Day 1 | Anterior | Squat | ...")
        const same = rowTypes(r);
        if (same.length === 1) type = same[0];
        // 2) nearest label above in the same column (column layout)
        if (!type) {
          for (let rr = r - 1; rr >= 0; rr--) {
            const t = hdr.get(`${rr},${c}`);
            if (t) {
              type = t;
              break;
            }
          }
        }
        // 3) nearest row above that has exactly one label (block layout)
        if (!type) {
          for (let rr = r - 1; rr >= 0; rr--) {
            const ts = rowTypes(rr);
            if (ts.length === 1) {
              type = ts[0];
              break;
            }
            if (ts.length > 1) break;
          }
        }
        // 4) the sheet itself is named after the day
        if (!type) type = sheetType;
        if (type === "rest") return;
        push(String(cell), type || "none");
      })
    );
  }
  found.none = found.none.slice(0, 120);
  return found;
}

async function handleXlsx(file) {
  if (!file) return;
  toast("جارٍ قراءة الملف…");
  try {
    await loadXLSX();
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const found = extractExercises(wb);
    const total = found.anterior.length + found.posterior.length + found.none.length;
    if (!total) {
      openModal(
        `<h2>لم نجد أسماء تمارين في الملف</h2><p>تأكد أن الملف يحتوي أسماء التمارين كنص في الخلايا. تقدر تضيف التمارين يدويًا من شاشة التمرين عبر «تعديل قائمة التمارين».</p>`,
        { cancel: closeModal },
        `<button class="btn btn-ghost" data-maction="cancel">حسنًا</button>`
      );
      return;
    }
    importPreview(found, file.name);
  } catch (e) {
    console.error(e);
    toast("تعذرت قراءة الملف. تأكد أنه بصيغة xlsx أو csv");
  }
}

function importPreview(found, fileName) {
  const items = [
    ...found.anterior.map((name) => ({ name, t: "anterior" })),
    ...found.posterior.map((name) => ({ name, t: "posterior" })),
    ...found.none.map((name) => ({ name, t: "skip", unsorted: true })),
  ];
  const rowHTML = (it, i) => `<div class="imp-row">
      <span class="nm ltr">${esc(it.name)}</span>
      <span class="seg" role="group" aria-label="${esc(it.name)}">
        <button class="a" data-maction="assign" data-i="${i}" data-t="anterior" aria-pressed="${it.t === "anterior"}" aria-label="Anterior">A</button>
        <button class="p" data-maction="assign" data-i="${i}" data-t="posterior" aria-pressed="${it.t === "posterior"}" aria-label="Posterior">P</button>
        <button class="x" data-maction="assign" data-i="${i}" data-t="skip" aria-pressed="${it.t === "skip"}" aria-label="تجاهل">–</button>
      </span></div>`;
  const draw = () => {
    const a = items.filter((x) => x.t === "anterior").length;
    const p = items.filter((x) => x.t === "posterior").length;
    const sorted = items.map((it, i) => [it, i]).filter(([it]) => !it.unsorted);
    const unsorted = items.map((it, i) => [it, i]).filter(([it]) => it.unsorted);
    return `<h2>راجع التمارين قبل الاعتماد</h2>
      <p>من ملف <span class="ltr">${esc(fileName)}</span>: <span class="ltr">Anterior</span> ${countText(a, "ex")}، و<span class="ltr">Posterior</span> ${countText(p, "ex")}. غيّر التصنيف من الأزرار A وP، واختر – لتجاهل أي عنصر.</p>
      ${sorted.length ? `<div class="imp-group"><h3>مصنّفة تلقائيًا</h3>${sorted.map(([it, i]) => rowHTML(it, i)).join("")}</div>` : ""}
      ${unsorted.length ? `<div class="imp-group"><h3>لم تُصنّف، ولن تضاف إلا إذا اخترت لها A أو P</h3>${unsorted.map(([it, i]) => rowHTML(it, i)).join("")}</div>` : ""}`;
  };
  openModal(
    draw(),
    {
      assign: (el) => {
        const it = items[+el.dataset.i];
        it.t = el.dataset.t;
        const body = modal.querySelector(".modal-body");
        const st = body.scrollTop;
        body.innerHTML = draw();
        body.scrollTop = st;
      },
      apply: () => {
        const next = { anterior: [], posterior: [] };
        for (const it of items) {
          if (it.t !== "anterior" && it.t !== "posterior") continue;
          const prev = [...S.templates.anterior, ...S.templates.posterior].find((e) => norm(e.name) === norm(it.name));
          next[it.t].push({ id: prev?.id || uid(), name: it.name });
        }
        if (!next.anterior.length && !next.posterior.length) {
          toast("اختر تمرينًا واحدًا على الأقل");
          return;
        }
        if (next.anterior.length) S.templates.anterior = next.anterior;
        if (next.posterior.length) S.templates.posterior = next.posterior;
        S.settings.imported = fileName;
        save();
        closeModal();
        render();
        toast(`تم استيراد ${countText(next.anterior.length + next.posterior.length, "ex")}`);
      },
      cancel: closeModal,
    },
    `<button class="btn btn-ghost" data-maction="cancel">إلغاء</button><button class="btn btn-primary" data-maction="apply">اعتماد القائمة</button>`
  );
}

/* ---------------- Backup / restore ---------------- */
// Share sheet on iPhone (Save to Files, AirDrop...), plain download elsewhere. False if cancelled.
async function shareFile(file, doneMsg) {
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "Iron Log" });
      return true;
    }
  } catch (e) {
    if (e.name === "AbortError") return false;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(doneMsg);
  return true;
}
async function backup() {
  const data = JSON.stringify({ app: "ironlog", exportedAt: new Date().toISOString(), state: S }, null, 1);
  const file = new File([data], `ironlog-backup-${todayISO()}.json`, { type: "application/json" });
  if (await shareFile(file, "تم تنزيل النسخة الاحتياطية")) {
    S.settings.lastBackup = Date.now();
    S.settings.backupSnooze = 0;
    save();
    render();
  }
}

/* The same workbook the OneDrive link uploads. */
async function exportXlsx() {
  if (!Report.loggedDates(S).length) return toast("ما فيه تمارين مسجلة للتصدير");
  try {
    await loadXLSX();
  } catch (e) {
    return toast("ما قدرت أحمّل مكتبة Excel. تأكد من الاتصال وجرب مرة ثانية");
  }
  const buf = XLSX.write(Report.buildWorkbook(XLSX, S), { bookType: "xlsx", type: "array" });
  const file = new File([buf], `ironlog-${todayISO()}.xlsx`, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  await shareFile(file, "تم تنزيل ملف Excel");
}

/* The data lives only on this phone, so nudge for a backup every two weeks. */
const BACKUP_EVERY_DAYS = 14;
function backupAgeDays() {
  return S.settings.lastBackup ? Math.floor((Date.now() - S.settings.lastBackup) / 864e5) : null;
}
function backupBanner() {
  if (Object.keys(S.logs).filter(hasSets).length < 3) return "";
  if (S.settings.backupSnooze && Date.now() < S.settings.backupSnooze) return "";
  const age = backupAgeDays();
  if (age !== null && age < BACKUP_EVERY_DAYS) return "";
  const msg =
    age === null
      ? "تمارينك محفوظة على هذا الجوال بس. نزّل نسخة احتياطية عشان ما تضيع لو غيرته."
      : `صار لك ${countText(age, "day")} بدون نسخة احتياطية.`;
  return `<div class="banner" style="margin:0 0 14px"><p>${msg} <button class="link" data-action="backup">نزّل نسخة الحين</button></p>
    <button class="x" data-action="snooze-backup" aria-label="ذكرني بعد أسبوع">${I.x}</button></div>`;
}
async function restore(file) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const st = parsed.state || parsed;
    if (!st.templates || !st.logs) throw new Error("shape");
    const n = Object.keys(st.logs).length;
    confirmModal(
      {
        title: "استعادة النسخة الاحتياطية؟",
        text: `ستحل بيانات النسخة (${countText(n, "day")} مسجلة) محل كل بياناتك الحالية على هذا الجهاز.`,
        ok: "استعادة",
      },
      () => {
        S = normalizeState(st);
        migrateWeekMode();
        save();
        ui.date = todayISO();
        render();
        toast("تمت استعادة بياناتك");
      }
    );
  } catch (e) {
    toast("الملف ليس نسخة احتياطية صالحة من Iron Log");
  }
}

/* ---------------- Events ---------------- */
document.addEventListener("click", (e) => {
  const m = e.target.closest("[data-maction]");
  if (m && modal.contains(m)) {
    modalActions[m.dataset.maction]?.(m);
    return;
  }
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const a = el.dataset.action;
  const type = typeFor(ui.date);

  switch (a) {
    case "tab":
      ui.tab = el.dataset.tab;
      ui.editing = false;
      // The workout tab always opens on today, even after browsing old days.
      if (ui.tab === "today") ui.date = todayISO();
      render();
      window.scrollTo(0, 0);
      break;
    case "pick":
      ui.date = el.dataset.date;
      ui.editing = false;
      render();
      break;
    case "cycle":
      ui.date = addDays(ui.date, 7 * Number(el.dataset.dir));
      ui.editing = false;
      render();
      break;
    case "go-today":
      ui.date = todayISO();
      render();
      break;
    case "open-date":
      ui.tab = "today";
      ui.date = el.dataset.date;
      render();
      window.scrollTo(0, 0);
      break;
    case "type-menu":
      typeMenu();
      break;
    case "set-type":
      setDayType(ui.date, el.dataset.type);
      break;
    case "open-ex":
      openSheet(el.dataset.id);
      break;
    case "close-sheet":
      closeSheet();
      break;
    case "scrim":
      if (!modal.hidden && modal.classList.contains("open")) closeModal();
      else closeSheet();
      break;
    case "add-set":
      addSet();
      break;
    case "del-set":
      deleteSet(Number(el.dataset.i));
      break;
    case "step":
      stepSet(Number(el.dataset.i), Number(el.dataset.dir), el.dataset.k || "w");
      break;
    case "copy-last":
      copyLast();
      break;
    case "set-warm": {
      const set = currentSets()[Number(el.dataset.i)];
      if (!set) break;
      if (set.t === "w") delete set.t;
      else set.t = "w";
      save();
      haptic();
      renderSheet();
      break;
    }
    case "od-in":
      OD.signIn();
      break;
    case "od-sync":
      OD.sync(true);
      break;
    case "od-out":
      OD.signOut();
      render();
      break;
    case "stats-range":
      ui.statsDays = Number(el.dataset.v);
      render();
      break;
    case "export-xlsx":
      exportXlsx();
      break;
    case "snooze-backup":
      S.settings.backupSnooze = Date.now() + 7 * 864e5;
      save();
      render();
      break;
    case "rest-start":
      haptic();
      startRest();
      break;
    case "rest-adj":
      adjustRest(Number(el.dataset.d));
      break;
    case "rest-stop":
      stopRest();
      break;
    case "set-rest":
      S.settings.rest = Number(el.dataset.v);
      save();
      render();
      break;
    case "set-autorest":
      S.settings.autoRest = el.dataset.v === "1";
      save();
      render();
      break;
    case "set-awake":
      S.settings.keepAwake = el.dataset.v === "1";
      save();
      keepAwake();
      render();
      break;
    case "edit-on":
      ui.editing = true;
      render();
      break;
    case "edit-off":
      ui.editing = false;
      render();
      break;
    case "ex-up":
    case "ex-down": {
      const list = S.templates[type];
      const i = Number(el.dataset.i);
      const j = a === "ex-up" ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) break;
      [list[i], list[j]] = [list[j], list[i]];
      save();
      render();
      break;
    }
    case "ex-rename":
      renameExercise(Number(el.dataset.i));
      break;
    case "ex-delete": {
      const list = S.templates[type];
      const i = Number(el.dataset.i);
      const [removed] = list.splice(i, 1);
      save();
      render();
      toast(`حُذف ${removed.name} من القائمة`, () => {
        list.splice(i, 0, removed);
        save();
        render();
      });
      break;
    }
    case "import-xlsx":
      $("#file-xlsx").click();
      break;
    case "hide-import":
      S.settings.hideImport = true;
      save();
      render();
      break;
    case "hide-install":
      S.settings.hideInstall = true;
      save();
      render();
      break;
    case "set-weekstart": {
      const n = Number(el.dataset.n);
      S.settings.weekStart = n;
      save();
      render();
      toast(`الدورة تبدأ يوم ${WD_LONG[n]}`);
      break;
    }
    case "set-step":
      S.settings.step = Number(el.dataset.v);
      save();
      render();
      break;
    case "set-bar":
      S.settings.bar = Number(el.dataset.v);
      save();
      render();
      break;
    case "reset-overrides": {
      const n = futureOverrides().length;
      futureOverrides().forEach((d) => delete S.overrides[d]);
      save();
      render();
      toast(`رجعت ${countText(n, "day")} للجدول`);
      break;
    }
    case "set-unit":
      S.settings.unit = el.dataset.v;
      save();
      render();
      break;
    case "backup":
      backup();
      break;
    case "restore":
      $("#file-backup").click();
      break;
    case "wipe":
      confirmModal(
        {
          title: "حذف كل البيانات؟",
          text: "سيُحذف سجل تمارينك وأوزانك وقائمة التمارين من هذا الجهاز نهائيًا. نزّل نسخة احتياطية أولًا إذا كنت تحتاجها.",
          ok: "حذف نهائي",
          danger: true,
        },
        () => {
          S = defaultState();
          save();
          ui.date = todayISO();
          render();
          toast("تم حذف كل البيانات");
        }
      );
      break;
  }
});

// weight typing: save on every keystroke, no re-render (keeps focus and keyboard)
// typing: save on every keystroke, no re-render (keeps focus and keyboard)
sheet.addEventListener("input", (e) => {
  if (!ui.sheetEx) return;
  const note = e.target.closest(".note-in");
  if (note) {
    const v = note.value.trim();
    if (v) S.notes[ui.sheetEx.id] = v;
    else delete S.notes[ui.sheetEx.id];
    save();
    return;
  }
  const rng = e.target.closest(".rng");
  if (rng) {
    const r = [...rangeFor(ui.sheetEx.id)];
    r[Number(rng.dataset.b)] = parseR(rng.value) || null;
    if (r[0] == null && r[1] == null) delete S.ranges[ui.sheetEx.id];
    else S.ranges[ui.sheetEx.id] = r;
    save();
    refreshPlaceholders();
    return;
  }
  const inp = e.target.closest(".w-input");
  if (!inp) return;
  const entry = ensureEntry(ui.date, ui.sheetEx);
  const set = entry.sets[Number(inp.dataset.i)];
  if (!set) return;
  if (inp.dataset.k === "r") set.r = parseR(inp.value);
  else set.w = parseW(inp.value);
  save();
  refreshPlaceholders();
});
sheet.addEventListener(
  "toggle",
  (e) => {
    if (e.target.id === "plates") ui.platesOpen = e.target.open;
  },
  true
);
sheet.addEventListener("focusin", (e) => {
  const inp = e.target.closest(".w-input, .rng");
  if (inp) setTimeout(() => inp.select(), 0);
});
sheet.addEventListener("focusout", (e) => {
  if (!ui.sheetEx) return;
  const rng = e.target.closest(".rng");
  if (rng) {
    const r = rangeFor(ui.sheetEx.id);
    // keep min <= max
    if (r[0] != null && r[1] != null && r[0] > r[1]) {
      S.ranges[ui.sheetEx.id] = [r[1], r[0]];
      save();
      sheet.querySelectorAll(".rng").forEach((x) => (x.value = S.ranges[ui.sheetEx.id][Number(x.dataset.b)]));
    } else rng.value = r[Number(rng.dataset.b)] ?? "";
    return;
  }
  const inp = e.target.closest(".w-input");
  if (!inp) return;
  const set = currentSets()[Number(inp.dataset.i)];
  if (set) inp.value = inp.dataset.k === "r" ? fmtR(set.r) : fmtW(set.w);
});
sheet.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.closest(".w-input, .rng, .note-in")) {
    e.preventDefault();
    e.target.blur();
  }
});

document.addEventListener("submit", (e) => {
  const f = e.target.closest("[data-form]");
  if (!f) return;
  e.preventDefault();
  if (f.dataset.form === "add-ex") {
    const name = f.name.value.trim();
    if (!name) return;
    const type = typeFor(ui.date);
    if (type === "rest") return;
    S.templates[type].push({ id: uid(), name });
    save();
    render();
    setTimeout(() => $('[data-form="add-ex"] input')?.focus(), 0);
  } else if (f.dataset.form === "rename") {
    modalActions.save?.();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!modal.hidden && modal.classList.contains("open")) closeModal();
  else if (ui.sheetEx) closeSheet();
});

app.addEventListener("input", (e) => {
  const id = e.target.closest(".od-id");
  if (id) OD.setClientId(id.value);
});

$("#file-xlsx").addEventListener("change", (e) => {
  handleXlsx(e.target.files[0]);
  e.target.value = "";
});
$("#file-backup").addEventListener("change", (e) => {
  restore(e.target.files[0]);
  e.target.value = "";
});

// Gestures follow two phases: while the finger is down the element moves 1:1 with it
// (no transition); on release it goes by distance OR flick speed, and a cancelled
// gesture snaps back quickly.

// Pull the sheet down to close it. The scrim fades with the drag.
(() => {
  let y0 = null,
    dy = 0,
    lastY = 0,
    lastT = 0,
    vy = 0;
  sheet.addEventListener(
    "touchstart",
    (e) => {
      const onHead = e.target.closest(".sheet-grip, .sheet-head");
      const body = $("#sheet-body");
      if (!onHead && body && body.scrollTop > 0) return;
      if (e.target.closest("input, button, summary")) return;
      y0 = lastY = e.touches[0].clientY;
      lastT = e.timeStamp;
      dy = vy = 0;
    },
    { passive: true }
  );
  sheet.addEventListener(
    "touchmove",
    (e) => {
      if (y0 == null) return;
      const y = e.touches[0].clientY;
      const dt = e.timeStamp - lastT;
      if (dt > 0) vy = 0.8 * ((y - lastY) / dt) + 0.2 * vy;
      lastY = y;
      lastT = e.timeStamp;
      dy = Math.max(0, y - y0);
      if (dy > 0) {
        sheet.style.transition = "none";
        sheet.style.transform = `translateY(${dy}px)`;
        scrim.style.transition = "none";
        scrim.style.opacity = String(1 - Math.min(dy / sheet.offsetHeight, 1));
      }
    },
    { passive: true }
  );
  const end = () => {
    if (y0 == null) return;
    y0 = null;
    const dismiss = dy > 110 || (dy > 24 && vy > 0.6);
    sheet.style.transition = dismiss ? "" : "transform 0.2s var(--ease-out)";
    sheet.style.transform = "";
    scrim.style.transition = "";
    scrim.style.opacity = "";
    if (dismiss) closeSheet();
    else setTimeout(() => (sheet.style.transition = ""), 220);
  };
  sheet.addEventListener("touchend", end);
  sheet.addEventListener("touchcancel", end);
})();

// Swipe sideways on the workout screen to move one day. RTL: the next day sits to the
// left, so dragging the page to the right brings it in.
(() => {
  let x0 = null,
    y0 = 0,
    lock = null,
    view = null,
    lastX = 0,
    lastT = 0,
    vx = 0;
  const reset = () => {
    x0 = null;
    lock = null;
  };
  app.addEventListener(
    "touchstart",
    (e) => {
      if (ui.tab !== "today" || ui.sheetEx || ui.editing || e.touches.length > 1) return;
      if (e.target.closest("input, textarea, form")) return;
      x0 = lastX = e.touches[0].clientX;
      y0 = e.touches[0].clientY;
      lastT = e.timeStamp;
      vx = 0;
      lock = null;
      view = app.querySelector(".view");
    },
    { passive: true }
  );
  app.addEventListener(
    "touchmove",
    (e) => {
      if (x0 == null || !view) return;
      const x = e.touches[0].clientX;
      const dx = x - x0;
      const dy = e.touches[0].clientY - y0;
      if (!lock) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        lock = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
        if (lock === "x") {
          view.style.animation = "none";
          view.style.transition = "none";
        }
      }
      if (lock !== "x") return;
      const dt = e.timeStamp - lastT;
      if (dt > 0) vx = 0.8 * ((x - lastX) / dt) + 0.2 * vx;
      lastX = x;
      lastT = e.timeStamp;
      view.style.transform = `translateX(${dx}px)`;
      view.style.opacity = String(1 - Math.min(Math.abs(dx) / window.innerWidth, 1) * 0.6);
    },
    { passive: true }
  );
  const end = () => {
    if (x0 == null) return;
    const dx = lastX - x0;
    const wasX = lock === "x";
    reset();
    if (!wasX || !view) return;
    const w = window.innerWidth;
    const go = Math.abs(dx) > w * 0.25 || (Math.abs(dx) > 30 && Math.abs(vx) > 0.5);
    if (!go) {
      view.style.transition = "transform 0.2s var(--ease-out), opacity 0.2s";
      view.style.transform = "";
      view.style.opacity = "";
      return;
    }
    const dir = dx > 0 ? 1 : -1;
    view.style.transition = "transform 0.15s ease-out, opacity 0.15s";
    view.style.transform = `translateX(${dir * w * 0.5}px)`;
    view.style.opacity = "0";
    setTimeout(() => {
      ui.date = addDays(ui.date, dir);
      ui.swipeIn = dir;
      render();
    }, 140);
  };
  app.addEventListener("touchend", end);
  app.addEventListener("touchcancel", end);
})();

/* ---------------- Rest timer ----------------
   Kept as an end timestamp (in its own storage key) so it survives the app
   being frozen or reloaded. iOS stops all JavaScript while the app is in the
   background, so the beep only plays if the app is open when time runs out. */
const REST_KEY = "ironlog.rest";
const restEl = $("#rest");
let rest = (() => {
  try {
    const r = JSON.parse(localStorage.getItem(REST_KEY));
    return r && r.end ? r : null;
  } catch (e) {
    return null;
  }
})();
let restTick = null;
let restDoneTimer = null;
let audioCtx = null;

function saveRest() {
  try {
    if (rest) localStorage.setItem(REST_KEY, JSON.stringify(rest));
    else localStorage.removeItem(REST_KEY);
  } catch (e) {}
}
// iOS only lets a page play sound after a tap, so the audio context is opened on one.
function unlockAudio() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) {}
}
function beep() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + 0.02;
  [0, 0.26, 0.52].forEach((d, i) => {
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.value = i === 2 ? 1320 : 880;
    g.gain.setValueAtTime(0.0001, t0 + d);
    g.gain.exponentialRampToValueAtTime(0.4, t0 + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.2);
    o.connect(g).connect(audioCtx.destination);
    o.start(t0 + d);
    o.stop(t0 + d + 0.22);
  });
}
function startRest(sec = S.settings.rest) {
  unlockAudio();
  clearTimeout(restDoneTimer);
  rest = { end: Date.now() + sec * 1000, dur: sec };
  saveRest();
  clearInterval(restTick);
  restTick = setInterval(drawRest, 250);
  drawRest();
  keepAwake();
}
function adjustRest(delta) {
  if (!rest || rest.done) return;
  rest.end += delta * 1000;
  rest.dur = Math.max(1, rest.dur + delta);
  saveRest();
  drawRest();
}
function stopRest() {
  rest = null;
  saveRest();
  clearInterval(restTick);
  clearTimeout(restDoneTimer);
  restTick = null;
  drawRest();
  keepAwake();
}
function finishRest() {
  clearInterval(restTick);
  restTick = null;
  const late = Date.now() - rest.end;
  // Ran out long ago while the app was closed: nothing useful to announce.
  if (late > 2 * 60 * 1000) return stopRest();
  rest.done = true;
  saveRest();
  if (late < 3000) {
    beep();
    navigator.vibrate?.([180, 90, 180]);
  }
  drawRest();
  keepAwake();
  restDoneTimer = setTimeout(stopRest, 20000);
}
function drawRest() {
  document.body.classList.toggle("rest-on", !!rest);
  if (!rest) {
    restEl.hidden = true;
    return;
  }
  const left = Math.max(0, Math.ceil((rest.end - Date.now()) / 1000));
  if (!rest.done && left <= 0) return finishRest();
  restEl.hidden = false;
  restEl.classList.toggle("is-done", !!rest.done);
  restEl.querySelector(".rest-label").textContent = rest.done ? "انتهت الراحة" : "راحة";
  restEl.querySelector(".rest-time").textContent = rest.done ? "0:00" : fmtClock(left);
  restEl.style.setProperty("--p", rest.done ? 1 : 1 - left / rest.dur);
}
// The pill sits above the tab bar, or above the sheet's footer when a sheet is open.
function placeRest() {
  const foot = ui.sheetEx && sheet.querySelector(".sheet-foot");
  if (foot) document.documentElement.style.setProperty("--rest-b", `${foot.offsetHeight + 10}px`);
  else document.documentElement.style.removeProperty("--rest-b");
}

/* ---------------- Screen wake lock ---------------- */
let wakeLock = null;
async function keepAwake() {
  if (!("wakeLock" in navigator)) return;
  const want =
    S.settings.keepAwake && document.visibilityState === "visible" && (!!ui.sheetEx || (!!rest && !rest.done));
  try {
    if (want && !wakeLock) {
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => (wakeLock = null));
    } else if (!want && wakeLock) {
      const w = wakeLock;
      wakeLock = null;
      await w.release();
    }
  } catch (e) {
    wakeLock = null;
  }
}

/* ---------------- Haptics ----------------
   Android has navigator.vibrate. iPhone has no vibration API, but Safari 18
   gives a light tap when a switch-style checkbox is toggled during a tap. */
const hapticLabel = (() => {
  const l = document.createElement("label");
  l.setAttribute("aria-hidden", "true");
  l.className = "haptic";
  l.innerHTML = '<input type="checkbox" switch tabindex="-1" />';
  document.body.appendChild(l);
  return l;
})();
function haptic() {
  if (navigator.vibrate) navigator.vibrate(12);
  else if (isIOS()) hapticLabel.click();
}

/* ---------------- Resume ----------------
   iOS keeps a home-screen app frozen in memory for days, and visibilitychange
   does not always fire when it comes back. So the app also watches for gaps in
   a one-minute timer: a gap means it was frozen. After a long break it opens
   on today's workout, whatever was on screen before. */
const AWAY_RESET_MS = 10 * 60 * 1000; // with an exercise sheet open
const AWAY_RESET_IDLE_MS = 60 * 1000; // on any other screen
let lastSeen = Date.now();
let pendingReload = false;

function goToday() {
  ui.tab = "today";
  ui.date = todayISO();
  ui.lastToday = ui.date;
  ui.editing = false;
  if (ui.sheetEx) closeSheet();
  else render();
  window.scrollTo(0, 0);
}

function onResume() {
  const away = Date.now() - lastSeen;
  lastSeen = Date.now();
  if (pendingReload && !ui.sheetEx) return location.reload();
  checkForUpdate();
  OD.sync();
  drawRest();
  keepAwake();
  if (away >= (ui.sheetEx ? AWAY_RESET_MS : AWAY_RESET_IDLE_MS)) return goToday();
  const t = todayISO();
  if (t !== ui.lastToday) {
    if (ui.date === ui.lastToday) ui.date = t;
    ui.lastToday = t;
    if (!ui.sheetEx) render();
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    save();
    OD.sync();
    lastSeen = Date.now();
    return;
  }
  onResume();
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) onResume();
});
window.addEventListener("focus", onResume);
window.addEventListener("pagehide", () => {
  save();
  lastSeen = Date.now();
});
setInterval(() => {
  if (document.visibilityState !== "visible") return;
  if (Date.now() - lastSeen > 90 * 1000) onResume();
  else lastSeen = Date.now();
}, 60 * 1000);

/* ---------------- Updates ----------------
   A new version installs in the background. The page reloads by itself when
   it is safe (no exercise sheet open), so nobody has to close the app twice. */
let swReg = null;
function checkForUpdate() {
  swReg?.update().catch(() => {});
}
function applyUpdate() {
  if (ui.sheetEx) pendingReload = true;
  else location.reload();
}

/* ---------------- Boot ---------------- */
render();
OD.finishSignIn().then(() => OD.sync());
window.addEventListener("online", () => OD.sync());
if (rest && !rest.done) restTick = setInterval(drawRest, 250);
drawRest();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (hadController) applyUpdate();
  });
  window.addEventListener("load", () =>
    navigator.serviceWorker
      .register("sw.js")
      .then((r) => (swReg = r))
      .catch(() => {})
  );
}
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
