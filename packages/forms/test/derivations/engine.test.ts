import { describe, expect, test } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import { derivationSupport } from '@/derivations/support';
import { insuredSum, projection, yearsToRetirement } from './fixtures';

describe('derivations on the engine', () => {
	test('an engine registers derivations in a read-only registry of its own', () => {
		const engine = createFormEngine({ derivations: [yearsToRetirement, insuredSum] });
		expect(engine.derivations.keys()).toEqual(['years-to-retirement', 'insured-sum']);
		expect(engine.derivations.get('insured-sum')?.metadata.name).toBe('Insured sum');
		expect(engine.derivations.kind).toBe('Derivation');
	});

	test('an engine without derivations has an empty registry', () => {
		expect(createFormEngine().derivations.size).toBe(0);
	});

	test('a later registration of one $type replaces the earlier one', () => {
		const replaced = { ...yearsToRetirement, metadata: { name: 'Replaced' } };
		const engine = createFormEngine({ derivations: [yearsToRetirement, replaced] });
		expect(engine.derivations.get('years-to-retirement')?.metadata.name).toBe('Replaced');
	});

	test("duplicates: 'error' throws duplicate-type naming the derivation", () => {
		expect(() =>
			createFormEngine({ derivations: [yearsToRetirement, yearsToRetirement], duplicates: 'error' }),
		).toThrow(
			expect.objectContaining({
				code: 'duplicate-type',
				message: "Derivation 'years-to-retirement' is registered twice.",
			}),
		);
	});

	test('a schema that is not a Standard Schema fails the build', () => {
		const broken = { ...yearsToRetirement, schema: {} } as unknown as typeof yearsToRetirement;
		expect(() => createFormEngine({ derivations: [broken] })).toThrow(
			expect.objectContaining({ code: 'invalid-schema' }),
		);
	});

	test('extend inherits the derivations and adds new ones', () => {
		const base = createFormEngine({ derivations: [yearsToRetirement] });
		const extended = base.extend({ derivations: [projection] });
		expect(extended.derivations.keys()).toEqual(['years-to-retirement', 'projection']);
		expect(base.derivations.keys()).toEqual(['years-to-retirement']);
	});

	test('extend takes its own duplicates option and checks the base registrations followed by the new ones', () => {
		const base = createFormEngine({ derivations: [yearsToRetirement] });
		expect(() => base.extend({ derivations: [yearsToRetirement], duplicates: 'error' })).toThrow(
			expect.objectContaining({ code: 'duplicate-type' }),
		);
	});

	test('the summary counts the derivations', () => {
		const engine = createFormEngine({ derivations: [yearsToRetirement] });
		expect(engine.getSummary().derivations).toEqual({ count: 1, types: ['years-to-retirement'] });
	});

	test('the registration keeps the types of its schemas', () => {
		const context = {
			inputs: { age: 70 },
			config: { retirementAge: 65 },
			signal: new AbortController().signal,
			fetch: () => Promise.reject(new Error('no network')),
		};
		expect(yearsToRetirement.derive(context)).toBe(0);
		const widened: z.output<typeof yearsToRetirement.schema> = { retirementAge: 65 };
		expect(widened).toEqual({ retirementAge: 65 });
	});
});

describe('the origins a derivation may reach', () => {
	test('are none by default, and the engine gives the ones it was built with as origins', () => {
		expect(createFormEngine({ derivations: [yearsToRetirement] }).getDerivationOrigins()).toEqual([]);
		const engine = createFormEngine({
			derivations: [yearsToRetirement],
			derivationOrigins: ['https://api.example.com/', 'https://api.example.com'],
		});
		expect(engine.getDerivationOrigins()).toEqual(['https://api.example.com']);
	});

	test('are checked when the engine is built, and a path or a text that is no origin throws naming the option', () => {
		expect(() =>
			createFormEngine({ derivations: [yearsToRetirement], derivationOrigins: ['https://api.example.com/v1'] }),
		).toThrow(/derivationOrigins/);
	});

	test('are not read by an engine without derivations, which holds no derivation code, and are checked once an extend registers one', () => {
		const base = createFormEngine({ derivationOrigins: ['https://api.example.com/v1'] });
		expect(() => base.extend({ derivations: [yearsToRetirement] })).toThrow(/derivationOrigins/);
	});

	test('are added to by extend, which inherits the parent list and does not change it', () => {
		const base = createFormEngine({
			derivations: [yearsToRetirement],
			derivationOrigins: ['https://a.example.com'],
		});
		const extended = base.extend({ derivationOrigins: ['https://b.example.com', 'https://a.example.com'] });
		expect(extended.getDerivationOrigins()).toEqual(['https://a.example.com', 'https://b.example.com']);
		expect(base.extend().getDerivationOrigins()).toEqual(['https://a.example.com']);
		expect(base.getDerivationOrigins()).toEqual(['https://a.example.com']);
	});

	test('survive an engine without derivations, so an extend that registers them has the list', () => {
		const base = createFormEngine({ derivationOrigins: ['https://a.example.com'] });
		const extended = base.extend({
			derivations: [yearsToRetirement],
			derivationOrigins: ['https://b.example.com'],
		});
		expect(extended.getDerivationOrigins()).toEqual(['https://a.example.com', 'https://b.example.com']);
	});
});

describe('a derivation that defineDerivation did not make', () => {
	const { [derivationSupport]: _support, ...plain } = insuredSum;

	test.each([
		['first', () => [plain, yearsToRetirement], 'insured-sum'],
		['second', () => [yearsToRetirement, plain], 'insured-sum'],
		['alone', () => [plain], 'insured-sum'],
	])('is refused by createFormEngine when it is %s, naming the $type and what to do', (_where, list, type) => {
		expect(() => createFormEngine({ derivations: list() as never })).toThrow(
			new RegExp(`'${type}' was not made with defineDerivation`),
		);
	});
});
