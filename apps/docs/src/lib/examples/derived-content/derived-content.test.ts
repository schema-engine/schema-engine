import { describe, expect, test, vi } from 'vitest';
import { createFormRuntime } from '@schema-engine/forms';
import { runDerivation } from '@schema-engine/forms/testing';
import { quote } from './config';
import { insuredSum, yearsLeft } from './derivations';
import { engine as reactEngine } from './derived-content.react';
import { engine as radiantEngine } from './derived-content.radiant';
import { quotes, type Quote } from './quote';

const host = { focus: vi.fn(), sync: vi.fn() };

describe.each([
	['React', reactEngine],
	['Radiant', radiantEngine],
])('the pension quote in the %s engine', (_renderer, engine) => {
	const config = engine.validateForm(quote);

	test('is a valid form that lists its two derivations', () => {
		expect(config.derivations?.map(({ id }) => id)).toEqual(['years-left', 'insured-sum']);
	});

	test('has no result until its inputs are filled in', () => {
		const runtime = createFormRuntime({ engine, config, host });
		expect(runtime.getDerived('years-left')).toEqual({ status: 'idle', reason: 'absent' });
		expect(runtime.getDerived('insured-sum')).toEqual({ status: 'idle', reason: 'absent' });
	});

	test('works out the years left, and the insured sum from them, as the visitor types', () => {
		const runtime = createFormRuntime({ engine, config, host });
		runtime.container.setValue('age', '45');
		expect(runtime.getDerived('years-left')).toEqual({ status: 'ready', value: 20 });
		expect(runtime.getDerived('insured-sum')).toEqual({ status: 'idle', reason: 'absent' });
		runtime.container.setValue('salary', '40000');
		expect(runtime.getDerived('insured-sum')).toEqual({ status: 'ready', value: 400_000 });
		runtime.container.setValue('age', '70');
		expect(runtime.getDerived('insured-sum')).toEqual({ status: 'ready', value: 0 });
	});

	test('is read by the report_quote action through context.form.getDerived', async () => {
		const runtime = createFormRuntime({ engine, config, host });
		runtime.mount();
		const seen: Quote[] = [];
		const record = (event: Event) => seen.push((event as CustomEvent<Quote>).detail);
		quotes.addEventListener('quote', record);
		runtime.container.setValue('age', '55');
		runtime.container.setValue('salary', '30000');
		await vi.waitFor(() => expect(seen.at(-1)).toEqual({ insured: 150_000 }));
		quotes.removeEventListener('quote', record);
	});
});

describe('the derivations', () => {
	test('years-left never goes below zero', () => {
		expect(runDerivation(yearsLeft, { config: { retirementAge: 65 }, inputs: { age: '70' } })).toEqual({
			status: 'ready',
			value: 0,
		});
	});

	test('insured-sum shares the salary over the years left', () => {
		expect(runDerivation(insuredSum, { config: { share: 0.5 }, inputs: { salary: '40000', years: 20 } })).toEqual({
			status: 'ready',
			value: 400_000,
		});
	});

	test('text that is not a whole number is a result that says so, not a throw', () => {
		expect(runDerivation(yearsLeft, { config: { retirementAge: 65 }, inputs: { age: '4a' } })).toMatchObject({
			status: 'idle',
			reason: 'invalid',
			issues: [{ type: 'inputMismatch', params: { path: 'age' } }],
		});
	});
});
