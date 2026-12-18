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

	test('are none while the result is idle, or failed with no list, which refuses every value', () => {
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
