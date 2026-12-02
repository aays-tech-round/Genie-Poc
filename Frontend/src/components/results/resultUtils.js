
export const MAX_BARS = 100; // both charts scroll, so the cap only keeps them responsive

export const toNumber = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  const n = Number(String(v).trim());
  return Number.isFinite(n) ? n : NaN;
};

export const isNumericColumn = (rows, col) => {
  let seen = 0;
  for (const r of rows) {
    const n = toNumber(r[col]);
    if (Number.isNaN(n)) return false;
    if (n !== null) seen++;
  }
  return seen > 0;
};

export const isYear = (v) => /^(19|20)\d{2}$/.test(String(v ?? '').trim());
const isDateLike = (v) => {
  const s = String(v ?? '').trim();
  return isYear(s) || (/^\d{4}-\d{2}(-\d{2})?([T ].*)?$/.test(s) && !Number.isNaN(Date.parse(s)));
};
export const timeValue = (v) => (isYear(v) ? Number(v) * 1e10 : Date.parse(String(v).trim()));

export const fmtFull = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
export const fmtCompact = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
export const formatValue = (n) => (n === null ? '—' : Math.abs(n) >= 1e6 ? fmtCompact.format(n) : fmtFull.format(n));

// Genie returns numbers as strings, sometimes in scientific notation ("1.37482663E8").
// Year columns stay as-is; other numbers get thousands separators.
export const formatCell = (v, numeric) => {
  if (!numeric) return String(v);
  const n = toNumber(v);
  return n === null || Number.isNaN(n) ? String(v) : fmtFull.format(n);
};

export const formatLabel = (v) => {
  if (v === null || v === undefined || v === '') return '—';
  const s = String(v);
  // Trim midnight timestamps down to the date
  return s.replace(/^(\d{4}-\d{2}-\d{2})[T ]00:00:00(\.0+)?Z?$/, '$1');
};

// "ytd_revenue_2025" -> "YTD revenue 2025", "part.code" -> "Part code"
const ACRONYMS = new Set(['ytd', 'mtd', 'qtd', 'yoy', 'mom', 'usa', 'us', 'uk', 'id', 'kpi', 'pct']);
export const prettyName = (col) => {
  const words = String(col).replace(/([a-z])([A-Z])/g, '$1 $2').split(/[\s_.]+/).filter(Boolean);
  return words
    .map((w, i) => {
      const lower = w.toLowerCase();
      if (ACRONYMS.has(lower)) return lower.toUpperCase();
      return i === 0 ? lower[0].toUpperCase() + lower.slice(1) : lower;
    })
    .join(' ');
};

// A one-row answer with a few numbers reads best as headline figures, not a table.
export function analyseStats(rows) {
  if (!Array.isArray(rows) || rows.length !== 1) return null;
  const row = rows[0];
  const columns = Object.keys(row);
  const metrics = columns.filter((c) => {
    const n = toNumber(row[c]);
    return n !== null && !Number.isNaN(n) && !isYear(row[c]);
  });
  if (metrics.length === 0 || metrics.length > 4) return null;
  const context = columns
    .filter((c) => !metrics.includes(c) && row[c] !== null && row[c] !== '')
    .map((c) => ({ name: prettyName(c), value: formatLabel(row[c]) }));
  return { metrics, context };
}

// "revenue_rank", "RowNumber", "customer_id", "rn" -> true. Matched on whole words, so
// "order_count" or "identity_score" are not caught.
const POSITION_OR_ID_WORDS = new Set(['rank', 'ranking', 'rn', 'id', 'position', 'pos', 'seq', 'sequence']);
const isPositionOrId = (col) => {
  const words = String(col).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_.-]+/);
  const joined = words.join(' ');
  return words.some((w) => POSITION_OR_ID_WORDS.has(w)) || /\brow (num|number|no)\b/.test(joined);
};

// Decide whether (and how) the rows can be charted.
export function analyse(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return null;
  const columns = Object.keys(rows[0] || {});
  if (columns.length < 2) return null;

  const numeric = columns.filter((c) => isNumericColumn(rows, c));
  let label = columns.find((c) => !numeric.includes(c));
  // All-numeric results can still be charted when the first column is a year
  if (!label && rows.every((r) => isYear(r[columns[0]]))) label = columns[0];
  if (!label) return null;

  // A column of years is a dimension, and a rank or ID is a position or code, not an amount:
  // none of them is something to plot (they stay in the table).
  const metrics = numeric.filter((c) => c !== label && !rows.every((r) => isYear(r[c])) && !isPositionOrId(c));
  if (metrics.length === 0) return null;

  // Repeated labels mean the rows need grouping first; one bar/point per row would mislead
  if (new Set(rows.map((r) => String(r[label]))).size !== rows.length) return null;

  const timeSeries = rows.length >= 3 && rows.every((r) => isDateLike(r[label]));
  return { label, metrics, kind: timeSeries ? 'line' : 'bar' };
}

// Pie / donut is offered for part-to-whole only: 3–6 slices (two read better as numbers,
// more than six are hard to tell apart), every value positive, and a metric whose values
// add up to a meaningful total. Averages, rates and percentages don't, so they stay bars.
const PIE_MAX_SLICES = 6;
const NON_ADDITIVE = new Set([
  'avg', 'average', 'mean', 'median', 'rate', 'ratio', 'pct', 'percent', 'percentage',
  'share', 'per', 'min', 'max', 'minimum', 'maximum', 'score', 'index', 'rank',
]);

const nameWords = (col) => String(col).replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_.-]+/);
const isAdditive = (metric) => !nameWords(metric).some((w) => NON_ADDITIVE.has(w));

export function canPie(rows, metric) {
  if (!Array.isArray(rows) || rows.length < 3 || rows.length > PIE_MAX_SLICES) return false;
  if (!isAdditive(metric)) return false;
  return rows.every((r) => {
    const n = toNumber(r[metric]);
    return n !== null && !Number.isNaN(n) && n > 0;
  });
}

// Stacking columns adds the metrics into one total per category, so it is offered only when
// that total means something: 2+ metrics that are amounts (not averages, rates, ...), none of
// them a reference value like a benchmark or target (those are compared against, not added),
// no negative values, and all on a similar scale (revenue in millions plus a quantity in
// thousands would be different units).
const REFERENCE_WORDS = new Set([
  'benchmark', 'target', 'budget', 'goal', 'forecast', 'plan', 'planned', 'baseline', 'threshold', 'limit', 'quota',
]);
const STACK_SCALE_RATIO = 50; // largest metric at most 50× the smallest

export function canStack(rows, metrics) {
  if (!Array.isArray(rows) || rows.length < 2 || metrics.length < 2) return false;
  if (!metrics.every((m) => isAdditive(m) && !nameWords(m).some((w) => REFERENCE_WORDS.has(w)))) return false;
  const peaks = metrics.map((m) => {
    const vals = rows.map((r) => toNumber(r[m]));
    if (vals.some((v) => v !== null && v < 0)) return -1;
    return Math.max(0, ...vals.filter((v) => v !== null));
  });
  if (peaks.some((p) => p <= 0)) return false;
  return Math.max(...peaks) / Math.min(...peaks) <= STACK_SCALE_RATIO;
}

// Chart colour for a series / category slot (0-based). Values live in charts.css (.viz),
// with light and dark steps; there are SERIES_COUNT of them and they never repeat.
export const SERIES_COUNT = 8;
export const seriesColor = (slot) => `var(--series-${(slot % SERIES_COUNT) + 1})`;

// Saves rows as a CSV file. Text that starts like a spreadsheet formula gets a leading '
// so Excel shows it instead of running it; numbers (including negatives) are left as they are.
export function downloadCsv(rows, name) {
  if (!Array.isArray(rows) || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const esc = (v) => {
    if (v === null || v === undefined) return '';
    let s = String(v);
    if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers, ...rows.map((r) => headers.map((h) => r[h]))]
    .map((line) => line.map(esc).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${String(name || 'result').replace(/[^\w.-]+/g, '_')}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

