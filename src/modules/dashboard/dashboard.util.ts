/**
 * Pure helper functions used by the Super Admin dashboard.
 * All "day" values are integers = number of days since 1970-01-01 in the
 * CLIENT time zone (so "today" matches what the user sees on screen).
 */

export const LEAD_STATUSES = [
  'New',
  'Positive',
  'Positive – Not Connected',
  'Negative',
  'Not Interested',
  'Callback Requested',
  'DND',
  'Interested',
  'Site Visit Required',
  'Site Visit Scheduled',
  'Site Visit Completed',
  'Converted',
] as const;

export const OPP_STAGES = [
  'Prospecting',
  'Qualified',
  'Proposal',
  'Negotiation',
  'Won',
  'Lost',
] as const;

/** Forward-moving part of the lead lifecycle (used by the conversion funnel). */
export const PIPE = [
  'Interested',
  'Site Visit Required',
  'Site Visit Scheduled',
  'Site Visit Completed',
  'Converted',
] as const;

export const DEFAULT_LEAD_OUTCOME = 'Said Not Looking Any Property Now';

/* ------------------------------------------------------------------ */
/* Day helpers                                                         */
/* ------------------------------------------------------------------ */
export const DAY_MS = 86400000;

export const dayOf = (d: Date | string | number, tz: number): number =>
  Math.floor((new Date(d).getTime() + tz * 60000) / DAY_MS);

export const dayToIso = (n: number): string =>
  new Date(n * DAY_MS).toISOString().slice(0, 10);

export const isoToDay = (s: string): number | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  return Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS);
};

const ymd = (n: number) => {
  const d = new Date(n * DAY_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: (d.getUTCDay() + 6) % 7 };
};
const mk = (y: number, m: number, d: number) => Math.floor(Date.UTC(y, m, d) / DAY_MS);

export function resolveRange(
  preset: string | undefined,
  from: string | undefined,
  to: string | undefined,
  today: number,
): [number, number] {
  const { y, m, dow } = ymd(today);
  const wk = today - dow;
  switch (preset) {
    case 'today':
      return [today, today];
    case 'yesterday':
      return [today - 1, today - 1];
    case 'week':
      return [wk, wk + 6];
    case 'lastweek':
      return [wk - 7, wk - 1];
    case 'month':
      return [mk(y, m, 1), mk(y, m + 1, 0)];
    case 'lastmonth':
      return [mk(y, m - 1, 1), mk(y, m, 0)];
    case 'quarter': {
      const q = Math.floor(m / 3) * 3;
      return [mk(y, q, 1), mk(y, q + 3, 0)];
    }
    case 'custom': {
      const a = isoToDay(from || '');
      const b = isoToDay(to || '');
      if (a !== null && b !== null) return a <= b ? [a, b] : [b, a];
      return [mk(y, 0, 1), mk(y, 11, 31)];
    }
    case 'year':
    default:
      return [mk(y, 0, 1), mk(y, 11, 31)];
  }
}

export const prevRange = (a: number, b: number): [number, number] => {
  const len = b - a + 1;
  return [a - 1 - (len - 1), a - 1];
};

export const inR = (d: number | null | undefined, a: number, b: number) =>
  d !== null && d !== undefined && d >= a && d <= b;

export const monthStart = (today: number, back: number) => {
  const { y, m } = ymd(today);
  return mk(y, m - back, 1);
};
export const monthKey = (n: number) => {
  const { y, m } = ymd(n);
  return y * 12 + m;
};
export const monthLabel = (n: number) =>
  new Date(n * DAY_MS).toLocaleString('en', { month: 'short', timeZone: 'UTC' });
export const weekStart = (today: number) => today - ymd(today).dow;
export const firstOfMonth = (today: number) => {
  const { y, m } = ymd(today);
  return mk(y, m, 1);
};
export const endOfMonth = (today: number) => {
  const { y, m } = ymd(today);
  return mk(y, m + 1, 0);
};

/** Next date (as day number) on which month/day of `src` falls, today included. */
export const nextAnniversary = (src: Date | string, today: number, tz: number) => {
  const s = ymd(dayOf(src, tz));
  const t = ymd(today);
  let n = mk(t.y, s.m, s.d);
  if (n < today) n = mk(t.y + 1, s.m, s.d);
  return { day: n, years: ymd(n).y - s.y };
};

/* ------------------------------------------------------------------ */
/* Parsers                                                             */
/* ------------------------------------------------------------------ */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Parses "2026-05-26", "26-May-2026", "26/05/2026" -> day number (or null). */
export function parseScheduleDate(raw?: string | null): number | null {
  if (!raw) return null;
  const s = String(raw).trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return mk(+m[1], +m[2] - 1, +m[3]);
  m = /^(\d{1,2})[-\s/]([A-Za-z]{3,9})[-\s/,]*(\d{4})/.exec(s);
  if (m) {
    const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase());
    if (mi >= 0) return mk(+m[3], mi, +m[1]);
  }
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(s);
  if (m) return mk(+m[3], +m[2] - 1, +m[1]);
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : Math.floor(t / DAY_MS);
}

/** "4:34pm" -> "16:34"; unknown formats are returned unchanged. */
export function normTime(raw?: string | null): string {
  if (!raw) return '';
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(String(raw).trim());
  if (!m) return String(raw);
  let h = +m[1];
  const ap = (m[3] || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

const UNIT: Record<string, number> = {
  k: 1e3, thousand: 1e3,
  l: 1e5, lac: 1e5, lacs: 1e5, lakh: 1e5, lakhs: 1e5, lakhsh: 1e5,
  cr: 1e7, crore: 1e7, crores: 1e7,
};

export const toRupees = (amount: number | undefined | null, unit?: string | null) => {
  const a = Number(amount) || 0;
  const u = UNIT[String(unit || '').trim().toLowerCase()];
  return u ? a * u : a;
};

/** "₹25 Lakh", "1.2 Cr", "2500000" -> rupees. */
export function parseMoney(raw?: string | number | null): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') return raw;
  const m = /([\d,.]+)\s*([A-Za-z]*)/.exec(String(raw).replace(/₹|rs\.?/gi, ''));
  if (!m) return 0;
  const n = parseFloat(m[1].replace(/,/g, ''));
  if (Number.isNaN(n)) return 0;
  return toRupees(n, m[2]);
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ------------------------------------------------------------------ */
/* Classifiers (DB -> dashboard vocabulary)                            */
/* ------------------------------------------------------------------ */
/**
 * The DB stores only  status = In Progress | Won | Lost  plus a free-text
 * `outcome` and the embedded `siteVisits[]`. The dashboard needs the richer
 * 12-value status. This function derives it. Edit the regexes to match the
 * words your team actually types in "Final Outcome".
 */
export function classifyLeadStatus(l: any): string {
  if (l.status === 'Won') return 'Converted';

  const visits: any[] = Array.isArray(l.siteVisits) ? l.siteVisits : [];
  const done = visits.some((v) => /complet|done|visited|attended/i.test(v?.visitStatus || ''));
  if (done) return 'Site Visit Completed';
  if (visits.length) return 'Site Visit Scheduled';

  const o = String(l.outcome || '').trim();
  const meaningful = o && o !== DEFAULT_LEAD_OUTCOME;

  if (meaningful) {
    if (/\bdnd\b|do not disturb/i.test(o)) return 'DND';
    if (/not\s+interested|no\s+interest|not\s+looking|disqualif|reject|out of business|cancel/i.test(o)) return 'Not Interested';
    if (/call\s*-?\s*back|callback|call me later/i.test(o)) return 'Callback Requested';
    if (/not\s+(connected|reachable|picked|answer)|switched\s*off|no\s+response|busy|unreachable/i.test(o)) return 'Positive – Not Connected';
    if (/site\s*visit/i.test(o)) return 'Site Visit Required';
    if (/negative/i.test(o)) return 'Negative';
    if (/interested|qualified|hot/i.test(o)) return 'Interested';
    if (/positive|warm/i.test(o)) return 'Positive';
  }

  if (l.status === 'Lost') return 'Negative';
  if (l.temperature === 'Hot') return 'Interested';
  if (l.temperature === 'Warm') return 'Positive';
  return 'New';
}

/** Opportunity has no stage column; "Purpose/Stage" text + status is used. */
export function classifyOppStage(o: any): string {
  if (o.status === 'Won') return 'Won';
  if (o.status === 'Lost') return 'Lost';
  const t = `${o.schedulePurpose || ''} ${o.scheduleRemark || ''}`;
  if (/negotiat|token|booking|final/i.test(t)) return 'Negotiation';
  if (/proposal|quotation|quote|offer/i.test(t)) return 'Proposal';
  if (/qualif|site\s*visit|meeting|requirement|demo/i.test(t)) return 'Qualified';
  return 'Prospecting';
}

export const pipeIndex = (status: string) => PIPE.indexOf(status as any);
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
