import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import type { FormValidationResult } from '@/lib/validate-form';
import { defineInput } from '@/types';
import { anyValue } from '../lib/any-value';

const field = defineInput({
	value: anyValue,
	$type: 'field',
	schema: z.looseObject({ $type: z.literal('field'), id: z.string(), name: z.string() }),
	metadata: { name: 'Field', category: 'input' },
	render: () => null,
});
const counts = { sm: 5, md: 7, lg: 9, xl: 11, '2xl': 13 };
const tracksTheme = { grid: { tracks: { min: '6rem', gap: '0.5rem', counts } } };

const formWith = (grid?: unknown, stepGrid?: unknown) => ({
	id: 'tracks',
	...(grid ? { grid } : {}),
	steps: [
		{
			id: 'main',
			title: 'Main',
			...(stepGrid ? { grid: stepGrid } : {}),
			elements: [{ $type: 'field', id: 'a', name: 'a' }],
		},
	],
});

const issuesOf = (engine: { safeValidateForm: (form: unknown) => FormValidationResult<unknown> }, form: unknown) => {
	const result = engine.safeValidateForm(form);
	if (result.success) return [];
	return result.issues.map(({ path, message }) => ({ path, message }));
};

describe("a grid's columns: 'tracks'", () => {
	const plain = createFormEngine({ elements: [field] });
	const withTracks = createFormEngine({ elements: [field], layout: tracksTheme });

	test('is accepted under a theme that declares tracks', () => {
		expect(
			issuesOf(withTracks, formWith({ columns: 'tracks' }, { responsive: { md: { columns: 'tracks' } } })),
		).toEqual([]);
	});

	test('is reported at the columns key of the form grid when the theme declares none', () => {
		expect(issuesOf(plain, formWith({ columns: 'tracks' }))).toEqual([
			{
				path: ['grid', 'columns'],
				message: `Form grid sets columns 'tracks' but the theme declares no grid.tracks to take the counts from; declare grid.tracks on the layout theme or set a number of columns.`,
			},
		]);
	});

	test('is not reported for a form grid whose responsive.default columns override it', () => {
		expect(issuesOf(plain, formWith({ columns: 'tracks', responsive: { default: { columns: 2 } } }))).toEqual([]);
	});

	test('is reported at the responsive.default key of a step grid that overrides its top-level columns', () => {
		expect(
			issuesOf(plain, formWith(undefined, { columns: 2, responsive: { default: { columns: 'tracks' } } })),
		).toEqual([
			{
				path: ['steps', 0, 'grid', 'responsive', 'default', 'columns'],
				message: `Step grid sets columns 'tracks' but the theme declares no grid.tracks to take the counts from; declare grid.tracks on the layout theme or set a number of columns.`,
			},
		]);
	});

	test('is reported at the breakpoint of a step grid that sets it', () => {
		expect(issuesOf(plain, formWith(undefined, { responsive: { md: { columns: 'tracks' } } }))).toEqual([
			{
				path: ['steps', 0, 'grid', 'responsive', 'md', 'columns'],
				message: `Step grid sets columns 'tracks' at 'md' but the theme declares no grid.tracks to take the counts from; declare grid.tracks on the layout theme or set a number of columns.`,
			},
		]);
	});

	test('is reported once for a form grid that several steps share', () => {
		const form = {
			id: 'tracks',
			grid: { columns: 'tracks' },
			steps: ['one', 'two'].map((id) => ({
				id,
				title: id,
				elements: [{ $type: 'field', id: `${id}-field`, name: `${id}-field` }],
			})),
		};
		expect(issuesOf(plain, form)).toHaveLength(1);
	});

	test('reports the form grid and the step grid that replaces it, each at its own path', () => {
		const issues = issuesOf(plain, formWith({ columns: 'tracks' }, { columns: 'tracks' }));
		expect(issues.map(({ path }) => path)).toEqual([
			['grid', 'columns'],
			['steps', 0, 'grid', 'columns'],
		]);
	});
});
