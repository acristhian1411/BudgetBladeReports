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

	it('previews a cooperative statement, showing the description and not a date', () => {
		// The bank names the movement date column "Fecha movim.", which used to
		// be picked as the description.
		const coopColumns = [
			{ index: 0, header: 'Fecha modulo' },
			{ index: 1, header: 'Fecha movim.' },
			{ index: 2, header: 'Suc.' },
			{ index: 3, header: 'Hora mov.' },
			{ index: 4, header: 'Nro. mov.' },
			{ index: 5, header: 'Cajero' },
			{ index: 6, header: 'Descripcion' },
			{ index: 7, header: 'Tarjeta' },
			{ index: 8, header: 'Debito' },
			{ index: 9, header: 'Credito' },
			{ index: 10, header: 'SALDO' },
		];
		const coopPreview = [
			[
				'05/10/2026', '05/10/2026', '10', '14:03', 'C 206091401', '900059',
				'CREDITO TRANSFERENCIA SIPAP OPER=10360073', '', '', '400.000', '416.185',
			],
			[
				'05/10/2026', '05/10/2026', '10', '14:04', 'C 206091458', '900059',
				'DEBITO CUENTA AHORRO/CU24HS OPER=179121986784223', '', '85.000', '', '331.185',
			],
		];
		const coopDetected = {
			header_row: 0,
			date: { column: 1, format: 'DD/MM/YYYY' },
			description: { columns: [6] },
			amount: { mode: 'split', egreso: 8, ingreso: 9 },
		};

		const { container } = render(ColumnMapping, {
			props: { columns: coopColumns, preview: coopPreview, detected: coopDetected },
		});

		expect(previewRows(container)).toEqual([
			[
				'2026-10-05',
				'CREDITO TRANSFERENCIA SIPAP OPER=10360073',
				'400.000',
				'Ingreso',
			],
			[
				'2026-10-05',
				'DEBITO CUENTA AHORRO/CU24HS OPER=179121986784223',
				'85.000',
				'Egreso',
			],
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
