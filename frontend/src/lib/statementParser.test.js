import { describe, it, expect } from 'vitest';
import { parseAmount, parseDate, formatAmount } from './statementParser.js';

/**
 * These cases mirror `backend/test/statement-parser.test.js`: the frontend
 * copy must parse exactly like the backend one, or the preview lies.
 */
describe('parseAmount', () => {
	it('handles Latin-American, US, and thousands-only formats', () => {
		expect(parseAmount('1.234,56')).toBe(1234.56);
		expect(parseAmount('1,234.56')).toBe(1234.56);
		expect(parseAmount('3.500.000')).toBe(3500000);
		expect(parseAmount('481,800')).toBe(481800);
		expect(parseAmount('1234,56')).toBe(1234.56);
		expect(parseAmount('1.234')).toBe(1234);
		expect(parseAmount('500')).toBe(500);
	});

	it('handles negative signs and parentheses', () => {
		expect(parseAmount('-25.000')).toBe(-25000);
		expect(parseAmount('(250.000)')).toBe(-250000);
		expect(parseAmount('250.000-')).toBe(-250000);
		expect(parseAmount('1.000,00')).toBe(1000);
	});

	it('returns null for non-numeric input', () => {
		expect(parseAmount('')).toBe(null);
		expect(parseAmount('abc')).toBe(null);
		expect(parseAmount(null)).toBe(null);
	});
});

describe('parseDate', () => {
	it('normalizes common date formats', () => {
		expect(parseDate('01/11/2024')).toBe('2024-11-01');
		expect(parseDate('2024-11-01')).toBe('2024-11-01');
		expect(parseDate('02/11/26')).toBe('2026-11-02');
		expect(parseDate('9/11/2026')).toBe('2026-11-09');
		expect(parseDate('garbage')).toBe(null);
	});
});

describe('formatAmount', () => {
	it('formats an absolute amount with thousand separators', () => {
		expect(formatAmount(481800)).toBe('481.800');
		expect(formatAmount(-481800)).toBe('481.800');
		expect(formatAmount(null)).toBe('');
	});
});
