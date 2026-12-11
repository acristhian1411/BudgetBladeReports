/**
 * Client-side mirror of the backend's amount/date parsing
 * (`backend/src/services/statementParser.js`) so the import preview can show
 * the exact values that will be imported without a server round-trip.
 *
 * Keep both copies in sync: `backend/test/statement-parser.test.js` and
 * `frontend/src/lib/statementParser.test.js` assert the same cases.
 */

const MONTHS_ES = {
  ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6,
  jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12,
};

const isoDate = (y, m, d) =>
  `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Parses a date token to 'YYYY-MM-DD', or null when unrecognized. */
export function parseDate(raw) {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;

  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return isoDate(m[1], m[2], m[3]);

  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) return isoDate(m[3], m[2], m[1]); // DD/MM/YYYY

  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})\b/);
  if (m) return isoDate(`20${m[3]}`, m[2], m[1]);

  m = s.match(
    /^(\d{1,2})\s+(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]*\.?\s*,?\s*(\d{4})/i,
  );
  if (m) return isoDate(m[3], MONTHS_ES[m[2].toLowerCase().slice(0, 3)], m[1]);

  return null;
}

/**
 * Parses a monetary amount to a number. Handles negative signs, parentheses,
 * and Latin-American ("1.234,56") vs US ("1,234.56") separators, plus
 * thousands-only groups ("3.500.000").
 */
export function parseAmount(raw) {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;

  let neg = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    neg = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/[^\d.,-]/g, '');
  if (!s) return null;
  if (s.startsWith('-')) {
    neg = true;
    s = s.slice(1);
  }
  if (s.endsWith('-')) {
    neg = true;
    s = s.slice(0, -1);
  }

  const commaCount = (s.match(/,/g) || []).length;
  const dotCount = (s.match(/\./g) || []).length;
  let decimalSep = null;

  if (commaCount > 0 && dotCount > 0) {
    decimalSep = s.lastIndexOf(',') > s.lastIndexOf('.') ? ',' : '.';
  } else if (commaCount > 1) {
    s = s.replace(/,/g, '');
  } else if (dotCount > 1) {
    s = s.replace(/\./g, '');
  } else if (commaCount === 1 || dotCount === 1) {
    const sep = commaCount === 1 ? ',' : '.';
    const decimals = s.length - s.lastIndexOf(sep) - 1;
    if (decimals === 3) {
      s = s.replace(sep, '');
    } else {
      decimalSep = sep;
    }
  }

  if (decimalSep) {
    const thousandsSep = decimalSep === ',' ? '.' : ',';
    s = s.split(thousandsSep).join('').split(decimalSep).join('.');
  }

  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return neg ? -Math.abs(n) : n;
}

/** Strips the thousands separators so the preview shows a readable amount. */
export function formatAmount(value) {
  if (value == null || !Number.isFinite(value)) return '';
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(
    Math.abs(value),
  );
}
