import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';
import * as z from 'zod/mini';
import { BaseFieldSchema } from '@/schemas/base-field';
import { defineInput } from '@/types';
import { createFormEngine } from '@/engine/create-form-engine';
import { logger } from '@/lib/logger';
import { documentElements, form, useFreshFormId, yearsLeft } from '../derivations/document-engine';
import { insuredSum, projection, yearsToRetirement } from '../derivations/fixtures';
import { chart, figure, uid } from './elements';

const engine = createFormEngine({
	elements: [...documentElements, chart, figure],
	derivations: [yearsToRetirement, insuredSum, projection],
});

const salary = { $type: 'number', name: 'salary', label: 'Salary' };
const projectionEntry = { $type: 'projection', id: 'projection', inputs: { salary: 'salary' } };

const issuesOf = (derivations: unknown, elements: unknown[]) => {
	const result = engine.safeValidateForm(form(derivations, [salary, ...elements]));
	return result.success ? [] : result.issues;
};

let warn: MockInstance<typeof logger.warn>;
beforeEach(() => {
	useFreshFormId();
	warn = vi.spyOn(logger, 'warn').mockImplementation(() => logger);
});
afterEach(() => warn.mockRestore());
const warned = (about: string) => warn.mock.calls.map(([message]) => message).filter((m) => m.includes(about));

describe('a bound prop names a derivation of the form', () => {
	test('a reference that names none is forms/unknown-derivation at its $from', () => {
		expect(issuesOf([projectionEntry], [{ $type: 'chart', id: uid(), data: { $from: 'projecton' } }])).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'data', '$from'],
				message: expect.any(String),
				code: 'forms/unknown-derivation',
				params: { id: 'projecton' },
			},
		]);
	});

	test('a form that lists no derivation refuses the reference too', () => {
		const issues = issuesOf(undefined, [{ $type: 'chart', id: uid(), data: { $from: 'projection' } }]);
		expect(issues.map(({ code }) => code)).toEqual(['forms/unknown-derivation']);
	});

	test('a path the answer has no member for is forms/derivation-path at its path', () => {
		const issues = issuesOf(
			[projectionEntry],
			[{ $type: 'figure', id: uid(), label: 'x', value: { $from: 'projection', path: 'peek.capital' } }],
		);
		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'value', 'path'],
				message: expect.any(String),
				code: 'forms/derivation-path',
				params: { key: 'value', from: 'projection', path: 'peek.capital' },
			},
		]);
	});

	test('a path the answer has is fine', () => {
		expect(
			issuesOf(
				[projectionEntry],
				[{ $type: 'figure', id: uid(), label: 'x', value: { $from: 'projection', path: 'peak.capital' } }],
			),
		).toEqual([]);
	});
});

describe('a bound element needs an id', () => {
	test('is forms/bound-without-key at the bound key when it has no id', () => {
		const issues = issuesOf([projectionEntry], [{ $type: 'chart', data: { $from: 'projection' } }]);
		expect(issues).toEqual([
			{
				path: ['steps', 0, 'elements', 1, 'data'],
				message: expect.stringContaining('id'),
				code: 'forms/bound-without-key',
				params: { type: 'chart', key: 'data' },
			},
		]);
	});

	test('is forms/bound-without-key for an element that has a name or an empty id, which no host could find again', () => {
		for (const identity of [{ name: 'chart' }, { id: '' }, { id: '', name: 'chart' }]) {
			expect(
				issuesOf([projectionEntry], [{ $type: 'chart', ...identity, data: { $from: 'projection' } }]).map(
					(issue) => issue.code,
				),
			).toEqual(['forms/bound-without-key']);
		}
	});

	test('is fine with an id, and an element that binds nothing needs none', () => {
		expect(issuesOf([projectionEntry], [{ $type: 'chart', id: 'c', data: { $from: 'projection' } }])).toEqual([]);
		expect(issuesOf([projectionEntry], [{ $type: 'chart', data: [] }])).toEqual([]);
	});
});

describe('a derivation nothing reads', () => {
	test('is warned of once when only a bound element could have read it, and not when one does', () => {
		issuesOf([projectionEntry], []);
		issuesOf([projectionEntry], []);
		expect(warned("Derivation 'projection'")).toHaveLength(1);
		warn.mockClear();
		useFreshFormId();
		issuesOf([projectionEntry], [{ $type: 'chart', id: uid(), data: { $from: 'projection' } }]);
		expect(warned("Derivation 'projection'")).toEqual([]);
	});

	test('is the coded issue forms/unread-derivation under strict, at the id of its entry', () => {
		const result = engine.safeValidateForm(form([projectionEntry], [salary]), { strict: true });
		expect(result).toMatchObject({
			success: false,
			issues: [
				{
					path: ['derivations', 0, 'id'],
					code: 'forms/unread-derivation',
					params: { derivation: 'projection' },
				},
			],
		});
		expect(warned("Derivation 'projection'")).toEqual([]);
	});

	test('is the same coded issue under strict for a form that was normalized before', () => {
		const normalized = engine.validateForm(form([projectionEntry], [salary]));
		const result = engine.safeValidateForm(normalized, { strict: true });
		expect(result).toMatchObject({ success: false, issues: [{ code: 'forms/unread-derivation' }] });
	});

	test('is no issue under strict once a bound element reads it', () => {
		const read = form([projectionEntry], [salary, { $type: 'chart', id: uid(), data: { $from: 'projection' } }]);
		expect(engine.safeValidateForm(read, { strict: true }).success).toBe(true);
	});

	test('a derivation read by another derivation is not warned of', () => {
		issuesOf(
			[
				{ ...yearsLeft },
				{ $type: 'insured-sum', id: 'insured', inputs: { salary: 'salary', years: { $from: 'years-left' } } },
			],
			[{ $type: 'figure', id: uid(), label: 'x', value: { $from: 'insured' } }],
		);
		expect(warned('is read by no other derivation')).toEqual([]);
	});
});

describe('an input element with a bound key', () => {
	const seen = vi.fn();
	const pick = defineInput({
		$type: 'pick',
		schema: z.extend(BaseFieldSchema, {
			$type: z.literal('pick'),
			choices: z.optional(z.array(z.string())),
			min: z._default(z.number(), 5),
		}),
		metadata: { name: 'Pick', category: 'input' },
		bindable: ['choices', 'min'],
		value: (config) => {
			seen(config.choices, config.min);
			return z.array(z.string());
		},
		derivedRules: (config) => {
			seen(config.choices, config.min);
			return [];
		},
		render: () => null,
	});

	test('its value declaration and derived rules read the key as undefined, never as a reference, even for a defaulted key', () => {
		const withPick = createFormEngine({ elements: [...documentElements, pick], derivations: [projection] });
		const config = withPick.validateForm(
			form(
				[projectionEntry],
				[
					salary,
					{
						$type: 'pick',
						id: 'tags',
						name: 'tags',
						choices: { $from: 'projection' },
						min: { $from: 'projection', path: 'monthly' },
					},
				],
			),
		);
		withPick.submissionSchema(config);
		expect(seen).toHaveBeenCalled();
		expect(seen.mock.calls.every(([choices, min]) => choices === undefined && min === undefined)).toBe(true);
	});
});
