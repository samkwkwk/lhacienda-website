// Open-now logic, in the farm's time zone. Used by the site and by test/hours.test.mjs.
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const toMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };

export function algiersNow(date = new Date()) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Algiers', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date)) p[x.type] = x.value;
  return { ymd: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

export function addDays(ymd, n) {
  const d = new Date(ymd + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const dayKey = (ymd) => DAYS[new Date(ymd + 'T12:00:00Z').getUTCDay()];

// Hours for one date: a special day wins, then Ramadan, then the weekly table.
export function rangesFor(cfg, ymd) {
  const sp = (cfg.specialDays || []).find((s) => s.date === ymd);
  if (sp) return sp.hours || [];
  const r = cfg.ramadan;
  if (r && r.start && r.end && ymd >= r.start && ymd <= r.end) return r.hours || [];
  return cfg.hours[dayKey(ymd)] || [];
}

// A close time at or before the open time (e.g. 20:00 to 01:00) runs past midnight. 24:00 means midnight.
const crosses = ([o, c]) => toMin(c) <= toMin(o);

export function status(cfg, date = new Date()) {
  const { ymd, min } = algiersNow(date);
  for (const r of rangesFor(cfg, ymd)) {
    const o = toMin(r[0]), c = toMin(r[1]);
    if (crosses(r) ? min >= o : min >= o && min < c) return { open: true, until: r[1] === '24:00' ? '00:00' : r[1] };
  }
  for (const r of rangesFor(cfg, addDays(ymd, -1))) {
    if (crosses(r) && min < toMin(r[1])) return { open: true, until: r[1] };
  }
  for (let i = 0; i < 8; i++) {
    const d = addDays(ymd, i);
    for (const [o] of rangesFor(cfg, d)) {
      if (i > 0 || toMin(o) > min) return { open: false, next: o, dayOffset: i, day: dayKey(d) };
    }
  }
  return { open: false };
}
