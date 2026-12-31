"use strict";

/* The numbers behind the analysis tab and the Excel file, so both always agree.
   Runs in the page and in Node (no DOM here). Weights are logged numbers in the
   chosen unit; warm-up sets never count. */
(function (root) {
  const TYPES = ["anterior", "posterior"];
  const TYPE_LABEL = { anterior: "Anterior", posterior: "Posterior" };
  const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  // Same order as SCHEDULE in app.js.
  const WEEK = ["anterior", "posterior", "rest", "anterior", "posterior", "rest", "rest"];

  const norm = (s) => String(s).toLowerCase().replace(/[\s\-_.()]+/g, " ").trim();
  const weekdayOf = (iso) => new Date(iso + "T12:00:00").getDay();
  const working = (sets) => (sets || []).filter((s) => s.t !== "w" && (s.w != null || s.r != null));
  const volume = (sets) => working(sets).reduce((a, s) => a + (s.w || 0) * (s.r || 0), 0);

  // Dates with at least one set, oldest first, from `since` on.
  function loggedDates(S, since = "") {
    return Object.keys(S.logs)
      .filter((d) => d >= since && Object.values(S.logs[d].ex || {}).some((e) => e.sets?.length))
      .sort();
  }

  // One entry per exercise (matched by name), list order first, removed ones after.
  function exerciseStats(S, since = "") {
    const map = new Map();
    const entry = (name, type) => {
      const k = norm(name);
      if (!map.has(k)) map.set(k, { name, type, sessions: [], sets: 0, volume: 0 });
      return map.get(k);
    };
    for (const t of TYPES) for (const e of S.templates[t] || []) entry(e.name, t);
    for (const d of loggedDates(S, since)) {
      for (const e of Object.values(S.logs[d].ex || {})) {
        const sets = working(e.sets);
        if (!sets.length) continue;
        const x = entry(e.name, S.logs[d].type);
        const top = sets.reduce((a, s) => ((s.w || 0) > (a.w || 0) || ((s.w || 0) === (a.w || 0) && (s.r || 0) > (a.r || 0)) ? s : a));
        x.sessions.push({ date: d, top: top.w ?? null, reps: top.r ?? null, sets: sets.length, volume: volume(sets) });
        x.sets += sets.length;
        x.volume += volume(sets);
      }
    }
    return [...map.values()].map((x) => {
      const weighted = x.sessions.filter((s) => s.top != null);
      const first = weighted[0]?.top ?? null;
      const last = weighted[weighted.length - 1]?.top ?? null;
      return {
        ...x,
        first,
        last,
        best: weighted.length ? Math.max(...weighted.map((s) => s.top)) : null,
        change: weighted.length > 1 ? Math.round((last - first) * 100) / 100 : null,
      };
    });
  }

  /* ---------------- Excel ---------------- */
  // Sheets: the weekly split, one grid per training day, every set as a row, and the analysis.
  function buildWorkbook(XLSX, S) {
    const unit = S.settings.unit === "lb" ? "lb" : "kg";
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    const add = (name, rows, widths) => {
      const ws = XLSX.utils.aoa_to_sheet(rows);
      ws["!cols"] = widths.map((wch) => ({ wch }));
      XLSX.utils.book_append_sheet(wb, ws, name);
      return ws;
    };
    const dates = loggedDates(S);

    const ws0 = S.settings.weekStart || 0;
    add(
      "الجدول",
      [
        ["اليوم", "النوع", "التمارين"],
        ...DAY_NAMES.map((day, wd) => {
          const t = WEEK[(wd - ws0 + 7) % 7];
          return [day, TYPE_LABEL[t] || "راحة", (S.templates[t] || []).map((e) => e.name).join("، ")];
        }),
      ],
      [12, 12, 110]
    );

    const stats = exerciseStats(S);
    for (const t of TYPES) {
      const days = dates.filter((d) => S.logs[d].type === t).reverse(); // newest next to the names
      const names = stats.filter((x) => x.type === t).map((x) => x.name);
      const cell = (d, name) =>
        Object.values(S.logs[d].ex || {})
          .filter((e) => norm(e.name) === norm(name))
          .flatMap((e) => e.sets || [])
          .map((s) => `${s.w ?? "–"}${s.r != null ? "×" + s.r : ""}${s.t === "w" ? " (إحماء)" : ""}`)
          .join(" ، ");
      add(
        TYPE_LABEL[t],
        [["التمرين", ...days], ...names.map((n) => [n, ...days.map((d) => cell(d, n))])],
        [26, ...days.map(() => 24)]
      );
    }

    const rows = [["التاريخ", "اليوم", "النوع", "التمرين", "المجموعة", "الوزن", "الوحدة", "العدات", "إحماء", "الحجم", "ملاحظة"]];
    for (const d of dates) {
      for (const [id, e] of Object.entries(S.logs[d].ex || {})) {
        (e.sets || []).forEach((s, i) => {
          const warm = s.t === "w";
          rows.push([
            d,
            DAY_NAMES[weekdayOf(d)],
            TYPE_LABEL[S.logs[d].type] || "",
            e.name,
            i + 1,
            s.w ?? "",
            unit,
            s.r ?? "",
            warm ? "نعم" : "",
            warm ? 0 : (s.w || 0) * (s.r || 0),
            S.notes[id] || "",
          ]);
        });
      }
    }
    add("السجل", rows, [12, 10, 11, 26, 9, 8, 7, 8, 7, 9, 26]);

    const head = ["التمرين", "النوع", "الجلسات", "المجموعات", `أول وزن (${unit})`, `آخر وزن (${unit})`, `أعلى وزن (${unit})`, "التغيّر", "الحجم الكلي"];
    const ws = add(
      "التحليل",
      [
        head,
        ...stats.map((x) => [x.name, TYPE_LABEL[x.type] || "", x.sessions.length, x.sets, x.first ?? "", x.last ?? "", x.best ?? "", x.change ?? "", x.volume]),
      ],
      [26, 11, 9, 11, 14, 14, 14, 9, 13]
    );
    // Sets, best weight and volume are formulas over the log sheet, so Excel recalculates them itself.
    const end = Math.max(rows.length, 2);
    const col = (c) => `'السجل'!$${c}$2:$${c}$${end}`;
    stats.forEach((x, i) => {
      const r = i + 2;
      const who = `${col("D")},$A${r},${col("I")},""`;
      ws[`D${r}`] = { t: "n", v: x.sets, f: `COUNTIFS(${who})` };
      if (x.best != null) ws[`G${r}`] = { t: "n", v: x.best, f: `_xlfn.MAXIFS(${col("F")},${who})` };
      ws[`I${r}`] = { t: "n", v: x.volume, f: `SUMIFS(${col("J")},${who})` };
    });
    return wb;
  }

  const api = { loggedDates, exerciseStats, buildWorkbook, volume, working };
  if (typeof module !== "undefined") module.exports = api;
  else root.Report = api;
})(this);
