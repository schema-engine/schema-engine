import { describe, expect, test } from 'vitest';
import { boundValueProps } from '@/derivations/bound-values';
import type { DerivedResult } from '@/derivations/types';
import { BREEDS, choiceEngine, choiceForm } from './options';

const config = choiceEngine.validateForm(
	choiceForm([{ $type: 'select', id: 'breed', name: 'breed', label: 'Breed', options: { $from: 'breeds' } }]),
);
const [, element] = config.steps[0]!.elements as unknown as Array<Record<string, unknown>>;
const registration = choiceEngine.elements.get('select')!;
const list = [...BREEDS.dog];

const propsOf = (result: DerivedResult | undefined, literal = element!) =>
	boundValueProps(registration, literal, () => result);

describe('the options a value declaration reads', () => {
	test('are the answer once the result is ready', () => {
		expect(propsOf({ status: 'ready', value: list })).toEqual({ options: list });
	});

	test('are the last good list while the result is pending or failed', () => {
		expect(propsOf({ status: 'pending', value: list })).toEqual({ options: list });
		expect(propsOf({ status: 'error', value: list, issues: [] })).toEqual({ options: list });
	});

	test('are none while the result is idle, or failed with no list, which refuses every selected value', () => {
		expect(propsOf({ status: 'idle', reason: 'absent' })).toEqual({ options: [] });
		expect(propsOf({ status: 'error', value: undefined, issues: [] })).toEqual({ options: [] });
		expect(propsOf(undefined)).toEqual({ options: [] });
	});

	test('are none while a list that does not fit the options is the answer', () => {
		expect(propsOf({ status: 'ready', value: [{ value: '', label: 'Empty' }] })).toEqual({ options: [] });
	});

	test('are unknown while the result is pending and has no list yet, which is not the same as none', () => {
		const props = propsOf({ status: 'pending', value: undefined });
		expect(props).toHaveProperty('options', undefined);
		expect(Object.keys(props ?? {})).toEqual(['options']);
	});

	test('are the last list the options accepted while a later answer is refused, pending or failed', () => {
		const twice = [
			{ value: 1, label: 'One' },
			{ value: '1', label: 'Text one' },
		];
		let current: DerivedResult = { status: 'ready', value: list };
		const read = () => current;
		const props = () => boundValueProps(registration, element!, read);
		expect(props()).toEqual({ options: list });
		for (const status of ['ready', 'pending', 'error'] as const) {
			current = { status, value: twice, ...(status === 'error' && { issues: [] }) } as DerivedResult;
			expect(props()).toEqual({ options: list });
		}
		current = { status: 'idle', reason: 'absent' };
		expect(props()).toEqual({ options: [] });
		current = { status: 'ready', value: twice };
		expect(props()).toEqual({ options: [] });
	});

	test('are not a list from before an answer that has nothing from the derivation', () => {
		let current: DerivedResult = { status: 'ready', value: list };
		const read = () => current;
		boundValueProps(registration, element!, read);
		current = { status: 'pending', value: undefined };
		expect(boundValueProps(registration, element!, read)).toEqual({ options: undefined });
		current = { status: 'ready', value: list };
		boundValueProps(registration, element!, read);
		current = { status: 'error', value: undefined, issues: [] };
		expect(boundValueProps(registration, element!, read)).toEqual({ options: [] });
	});

	test('are none once a ready answer holds nothing where the reference reads', () => {
		const member = { ...element!, options: { $from: 'breeds', path: 'list' } } as unknown as Record<
			string,
			unknown
		>;
		let current: DerivedResult = { status: 'ready', value: { list } };
		const read = () => current;
		expect(boundValueProps(registration, member, read)).toEqual({ options: list });
		current = { status: 'ready', value: { list: undefined } };
		expect(boundValueProps(registration, member, read)).toEqual({ options: [] });
	});

	test('are the same object while the results are the same, and none for an element that binds nothing', () => {
		const ready: DerivedResult = { status: 'ready', value: list };
		const read = () => ready;
		const first = boundValueProps(registration, element!, read);
		expect(boundValueProps(registration, element!, read)).toBe(first);
		expect(boundValueProps(registration, element!, () => ({ status: 'ready', value: list }))).not.toBe(first);
		const literal = { ...element!, options: list } as unknown as Record<string, unknown>;
		expect(propsOf(ready, literal)).toBeUndefined();
	});
});
