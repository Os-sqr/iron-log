"use strict";

/* The analysis tab. Numbers come from report.js, the same ones the Excel file gets.
   Uses S, ui, app and the date and format helpers from app.js. Charts are plain SVG:
   time runs left to right, and tapping a point writes its value under the chart. */
const STAT_RANGES = [
  [28, "4 أسابيع"],
  [91, "3 أشهر"],
  [0, "الكل"],
];
const CHART_W = 320;

const num = (n) => Math.round(n).toLocaleString("en-US");
const shortDate = (iso) => `${fromISO(iso).getDate()}/${fromISO(iso).getMonth() + 1}`;

// Rounded top, flat on the baseline.
function barPath(x, y, w, h) {
  const r = Math.min(4, h, w / 2);
  return `M${x} ${y + h}v${r - h}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`;
}

function axis(max, top, bottom) {
  return [0, 0.5, 1]
    .map((f) => {
      const y = bottom - f * (bottom - top);
      return `<line class="grid" x1="34" x2="${CHART_W}" y1="${y}" y2="${y}"/><text x="0" y="${y + 4}">${num(max * f)}</text>`;
    })
    .join("");
}

// Volume of the last 8 weeks, one pair of bars (Anterior, Posterior) per week.
function weeklyHTML() {
  const thisWeek = cycleDates(todayISO())[0];
  const weeks = Array.from({ length: 8 }, (_, i) => ({ start: addDays(thisWeek, -7 * (7 - i)), anterior: 0, posterior: 0, days: 0 }));
  for (const d of Report.loggedDates(S, weeks[0].start)) {
    const wk = weeks.filter((w) => w.start <= d).pop();
    wk.days++;
    for (const e of Object.values(S.logs[d].ex)) {
      if (S.logs[d].type in wk) wk[S.logs[d].type] += Report.volume(e.sets);
    }
  }
  const max = Math.max(...weeks.map((w) => Math.max(w.anterior, w.posterior)));
  if (!max) return "";
  const top = 8;
  const bottom = 128;
  const slot = (CHART_W - 36) / weeks.length;
  const bars = weeks
    .map((w, i) => {
      const x = 36 + i * slot;
      const text = `أسبوع ${shortDate(w.start)}: ${countText(w.days, "day")}، Anterior ${num(w.anterior)}، Posterior ${num(w.posterior)} ${unitLabel()}`;
      const one = (v, dx, cls) => {
        if (!v) return "";
        const h = Math.max(2, (v / max) * (bottom - top));
        return `<path class="${cls}" d="${barPath(x + dx, bottom - h, 12, h)}"/>`;
      };
      return `${one(w.anterior, slot / 2 - 13, "bar-a")}${one(w.posterior, slot / 2 + 1, "bar-p")}
        <text x="${x + slot / 2}" y="${bottom + 16}" text-anchor="middle">${shortDate(w.start)}</text>
        <rect class="hit" x="${x}" y="0" width="${slot}" height="${bottom + 20}" data-tip="${esc(text)}" tabindex="0" aria-label="${esc(text)}"/>`;
    })
    .join("");
  return `<section>
      <h2 class="chart-h">الحجم الأسبوعي</h2>
      <p class="chart-sub">الوزن × العدات لآخر 8 أسابيع. اضغط أي أسبوع للتفاصيل.</p>
      <div class="legend ltr"><span><i style="background:var(--red)"></i>Anterior</span><span><i style="background:var(--blue)"></i>Posterior</span></div>
      <svg class="chart" viewBox="0 0 ${CHART_W} 148" role="img" aria-label="الحجم الأسبوعي">${axis(max, top, bottom)}${bars}</svg>
      <p class="readout" aria-live="polite"></p>
    </section>`;
}

// Heaviest working set of each session.
function lineHTML(x) {
  const pts = x.sessions.filter((s) => s.top != null);
  if (pts.length < 2) return `<p class="chart-sub">يظهر الرسم بعد جلستين مسجلتين بالوزن.</p>`;
  const lo = Math.min(...pts.map((s) => s.top));
  const hi = Math.max(...pts.map((s) => s.top));
  const pad = (hi - lo || 5) * 0.15;
  const min = Math.max(0, lo - pad);
  const max = hi + pad;
  const top = 8;
  const bottom = 108;
  const px = (i) => 42 + (i * (CHART_W - 50)) / (pts.length - 1);
  const py = (v) => bottom - ((v - min) / (max - min)) * (bottom - top);
  const grid = [...new Set([lo, hi])]
    .map((v) => `<line class="grid" x1="34" x2="${CHART_W}" y1="${py(v)}" y2="${py(v)}"/><text x="0" y="${py(v) + 4}">${fmtW(v)}</text>`)
    .join("");
  const step = (CHART_W - 50) / (pts.length - 1);
  const dots = pts
    .map((s, i) => {
      const text = `${dayLabel(s.date)}: ${fmtW(s.top)} ${unitLabel()}${s.reps != null ? ` × ${s.reps}` : ""}، ${countText(s.sets, "set")}`;
      return `${pts.length <= 20 || i === pts.length - 1 ? `<circle class="dot" cx="${px(i)}" cy="${py(s.top)}" r="4"/>` : ""}
        <rect class="hit" x="${px(i) - step / 2}" y="0" width="${step}" height="${bottom + 6}" data-tip="${esc(text)}" tabindex="0" aria-label="${esc(text)}"/>`;
    })
    .join("");
  return `<svg class="chart" viewBox="0 0 ${CHART_W} 130" role="img" aria-label="أعلى وزن في كل جلسة">${grid}
      <path class="line" d="${pts.map((s, i) => `${i ? "L" : "M"}${px(i)} ${py(s.top)}`).join("")}"/>${dots}
      <text x="42" y="126">${shortDate(pts[0].date)}</text><text x="${CHART_W}" y="126" text-anchor="end">${shortDate(pts[pts.length - 1].date)}</text>
    </svg>
    <p class="readout" aria-live="polite"></p>`;
}

function exRowHTML(x) {
  const change =
    x.change == null ? "" : x.change === 0 ? "، ثابت" : `، ${x.change > 0 ? "زاد" : "نقص"} ${fmtW(Math.abs(x.change))} ${unitLabel()}`;
  const rows = x.sessions
    .slice(-8)
    .reverse()
    .map((s) => `<tr><td>${esc(dayLabel(s.date))}</td><td class="num">${s.top == null ? "–" : fmtW(s.top)}${s.reps != null ? ` × ${s.reps}` : ""}</td><td>${countText(s.sets, "set")}</td></tr>`)
    .join("");
  return `<li><details class="ex-row ${x.type === "posterior" ? "p" : "a"}">
      <summary>
        <span class="name ltr">${esc(x.name)}</span>
        <span class="meta">${x.sessions.length ? `جلسات: ${x.sessions.length}${change}` : "ما سجلته في هذه الفترة"}</span>
        <span class="best num">${x.best == null ? "–" : fmtW(x.best)}<small>أعلى ${unitLabel()}</small></span>
      </summary>
      ${
        x.sessions.length
          ? `<div class="ex-body">${lineHTML(x)}
        <table><thead><tr><th>التاريخ</th><th>أثقل مجموعة</th><th>المجموعات</th></tr></thead><tbody>${rows}</tbody></table></div>`
          : ""
      }
    </details></li>`;
}

function renderStats() {
  document.body.dataset.type = "rest";
  ui.prevType = null;
  if (!Report.loggedDates(S).length) {
    app.innerHTML = `<div class="view">
      <h1 class="page-title">التحليل</h1>
      <div class="empty-state"><h2>ما فيه شي نحلله للحين</h2><p>سجل أول تمرين، وبعدها تشوف هنا حجمك الأسبوعي وتطور أوزانك.</p>
      <button class="btn btn-ghost" data-action="tab" data-tab="today">ابدأ تمرين اليوم</button></div></div>`;
    return;
  }
  const days = ui.statsDays ?? 91;
  const since = days ? addDays(todayISO(), 1 - days) : "";
  const dates = Report.loggedDates(S, since);
  const stats = Report.exerciseStats(S, since);
  const total = (k) => stats.reduce((a, x) => a + x[k], 0);
  const seg = STAT_RANGES.map(([v, l]) => `<button data-action="stats-range" data-v="${v}" aria-pressed="${days === v}">${l}</button>`).join("");
  const group = (type) => {
    const list = stats.filter((x) => x.type === type);
    return list.length ? `<h2 class="chart-h ltr">${TYPE_NAME[type]}</h2><ul class="ex-list">${list.map(exRowHTML).join("")}</ul>` : "";
  };
  app.innerHTML = `<div class="view">
    <h1 class="page-title">التحليل</h1>
    <div class="seg-wide range-seg">${seg}</div>
    <dl class="totals">
      <div><dt>حصص</dt><dd class="num">${dates.length}</dd></div>
      <div><dt>مجموعات</dt><dd class="num">${num(total("sets"))}</dd></div>
      <div><dt>الحجم (${unitLabel()})</dt><dd class="num">${num(total("volume"))}</dd></div>
    </dl>
    ${weeklyHTML()}
    ${group("anterior")}
    ${group("posterior")}
  </div>`;
}

function showTip(e) {
  const hit = e.target.closest?.(".chart .hit");
  if (!hit) return;
  hit.ownerSVGElement.nextElementSibling.textContent = hit.dataset.tip;
}
["click", "pointerover", "focusin"].forEach((t) => document.addEventListener(t, showTip));
