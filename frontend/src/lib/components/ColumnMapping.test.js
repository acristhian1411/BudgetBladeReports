import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/svelte';
import ColumnMapping from './ColumnMapping.svelte';

// The exact grid of the bank PDF: accented, uppercase headers.
const COLUMNS = [
	{ index: 0, header: 'FECHA' },
	{ index: 1, header: 'SALDO RESUMEN' },
	{ index: 2, header: 'DESCRIPCIÓN ANTERIOR' },
	{ index: 3, header: 'REFERENCIA' },
	{ index: 4, header: 'DÉBITOS' },
	{ index: 5, header: 'CRÉDITOS' },
	{ index: 6, header: 'SALDO 4,010,455' },
];

const PREVIEW = [
	['02/11/26', 'Compra Negocio', 'LA SIRENITA', '5827386050', '481,800', '', '3,528,655'],
	['02/11/26', 'Compra Negocio', 'KEILA SRL-TERMINAL', '5827441346', '118,000', '', '3,410,655'],
	['03/11/26', 'Transf. SPI VICTOR', 'FRANCISCO OJEDA', 'FRA 31', '', '25.000', '3,400,655'],
];

const DETECTED_SPLIT = {
	header_row: 0,
	date: { column: 0, format: 'DD/MM/YYYY' },
	description: { columns: [2] },
	amount: { mode: 'split', egreso: 4, ingreso: 5 },
};

const DETECTED_SIGNED = {
	header_row: 0,
	date: { column: 0, format: 'DD/MM/YYYY' },
	description: { columns: [2] },
	amount: { mode: 'signed', column: 4 },
};

/** Reads the "Vista previa del resultado" table as row objects. */
function previewRows(container) {
	const tables = container.querySelectorAll('table');
	const body = tables[tables.length - 1].querySelector('tbody');
	return [...body.querySelectorAll('tr')].map((tr) =>
		[...tr.querySelectorAll('td')].map((td) => td.textContent.trim()),
	);
}

describe('ColumnMapping', () => {
	it('pre-selects the detected roles on every column', () => {
		const { container } = render(ColumnMapping, {
			props: { columns: COLUMNS, preview: PREVIEW, detected: DETECTED_SPLIT },
		});

		const values = [...container.querySelectorAll('select')].map((s) => s.value);
		expect(values).toEqual([
			'date',
			'ignore',
			'description',
			'ignore',
			'amount_egreso',
			'amount_ingreso',
			'ignore',
		]);
	});

	it('previews split debit/credit columns as ingresos and egresos', () => {
		const { container } = render(ColumnMapping, {
			props: { columns: COLUMNS, preview: PREVIEW, detected: DETECTED_SPLIT },
		});

		expect(previewRows(container)).toEqual([
			['2026-11-02', 'LA SIRENITA', '481.800', 'Egreso'],
			['2026-11-02', 'KEILA SRL-TERMINAL', '118.000', 'Egreso'],
			['2026-11-03', 'FRANCISCO OJEDA', '25.000', 'Ingreso'],
		]);
	});

	it('previews a single signed column, treating negative amounts as egresos', () => {
		const { container } = render(ColumnMapping, {
			props: {
				columns: COLUMNS,
				preview: [
					['02/11/26', 'Compra Negocio', 'LA SIRENITA', '5827386050', '-481,800', '', '3,528,655'],
					['03/11/26', 'Transf. SPI', 'FRANCISCO OJEDA', 'FRA 31', '10.000', '', '3,400,655'],
				],
				detected: DETECTED_SIGNED,
			},
		});

		expect(previewRows(container)).toEqual([
			['2026-11-02', 'LA SIRENITA', '481.800', 'Egreso'],
			['2026-11-03', 'FRANCISCO OJEDA', '10.000', 'Ingreso'],
		]);
	});

	it('previews a lone Egresos column, reading negative amounts as egresos', async () => {
		const { container } = render(ColumnMapping, {
			props: {
				columns: COLUMNS,
				preview: [
					['02/11/26', 'Compra Negocio', 'LA SIRENITA', '5827386050', '-481,800', '', '3,528,655'],
				],
				detected: DETECTED_SIGNED,
			},
		});

		// Drop the "Monto (con signo)" role, leaving only "Egresos" on DÉBITOS.
		const selects = [...container.querySelectorAll('select')];
		await fireEvent.change(selects[4], { target: { value: 'amount_egreso' } });

		expect(previewRows(container)).toEqual([
			['2026-11-02', 'LA SIRENITA', '481.800', 'Egreso'],
		]);
	});

	it('dispatches a split mapping when both amount columns are selected', async () => {
		const onMap = vi.fn();
		const { container, component } = render(ColumnMapping, {
			props: { columns: COLUMNS, preview: PREVIEW, detected: DETECTED_SPLIT },
		});
		component.$on('map', (e) => onMap(e.detail));

		await fireEvent.click(container.querySelector('button'));

		expect(onMap).toHaveBeenCalledWith({
			mapping: {
				header_row: 0,
				date: { column: 0, format: 'DD/MM/YYYY' },
				description: { columns: [2] },
				amount: { mode: 'split', egreso: 4, ingreso: 5 },
			},
			saveTemplate: true,
		});
	});

	it('dispatches a signed mapping when only one amount column is selected', async () => {
		const onMap = vi.fn();
		const { container, component } = render(ColumnMapping, {
			props: { columns: COLUMNS, preview: PREVIEW, detected: DETECTED_SPLIT },
		});
		component.$on('map', (e) => onMap(e.detail));

		// Drop the "Ingresos" role from CRÉDITOS, leaving DÉBITOS as the only
		// amount column (egresos expressed as negative amounts).
		const selects = [...container.querySelectorAll('select')];
		await fireEvent.change(selects[5], { target: { value: 'ignore' } });
		await fireEvent.click(container.querySelector('button'));

		expect(onMap).toHaveBeenCalledWith({
			mapping: {
				header_row: 0,
				date: { column: 0, format: 'DD/MM/YYYY' },
				description: { columns: [2] },
				amount: { mode: 'signed', column: 4 },
			},
			saveTemplate: true,
		});
	});

	it('refuses to submit without a date column', async () => {
		const onMap = vi.fn();
		const { container, component } = render(ColumnMapping, {
			props: { columns: COLUMNS, preview: PREVIEW, detected: DETECTED_SPLIT },
		});
		component.$on('map', (e) => onMap(e.detail));

		const selects = [...container.querySelectorAll('select')];
		await fireEvent.change(selects[0], { target: { value: 'ignore' } });
		await fireEvent.click(container.querySelector('button'));

		expect(onMap).not.toHaveBeenCalled();
		expect(container.textContent).toContain('Elegí una columna de Fecha');
	});
});
