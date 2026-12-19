import { describe, expect, test } from 'vitest';
import { findChoiceOption, hasSettledOptions, isSameChoice, pickChoiceValues } from '@/index';

const options = [
	{ value: 1, label: 'One' },
	{ value: 'two', label: 'Two' },
	{ value: 3, label: 'Three', disabled: true },
];

describe('isSameChoice', () => {
	test('compares two values by their text, as a control keys an option', () => {
		expect(isSameChoice(1, '1')).toBe(true);
		expect(isSameChoice('two', 'two')).toBe(true);
		expect(isSameChoice(1, 2)).toBe(false);
	});
});

describe('findChoiceOption', () => {
	test('is the option spelled like the value, whatever type each is, disabled or not', () => {
		expect(findChoiceOption(options, '1')).toBe(options[0]);
		expect(findChoiceOption(options, 3)).toBe(options[2]);
	});

	test('is nothing for a value no option is spelled like', () => {
		expect(findChoiceOption(options, 'four')).toBeUndefined();
		expect(findChoiceOption(options, '')).toBeUndefined();
		expect(findChoiceOption(options, undefined)).toBeUndefined();
	});
});

describe('pickChoiceValues', () => {
	test.each([true, false])('writes each key as its option declares it (settled: %s)', (settled) => {
		expect(pickChoiceValues(options, ['1'], ['1', 'two'], settled)).toEqual([1, 'two']);
	});

	test('leaves out what a settled list lacks or disables, held or reported', () => {
		expect(pickChoiceValues(options, [3, 'gone'], ['3', 'gone', 'two'], true)).toEqual(['two']);
	});

	test('keeps, while the list is not settled, the held values no enabled option holds, as the form holds them', () => {
		expect(pickChoiceValues(options, ['3', 7, 1], ['two'], false)).toEqual(['3', 7, 'two']);
	});

	test('writes the choices in the order the control reports them', () => {
		expect(pickChoiceValues(options, [1, 'two'], ['two', '1'], true)).toEqual(['two', 1]);
		expect(pickChoiceValues(options, ['two'], ['1', 'two'], true)).toEqual([1, 'two']);
	});

	test('keeps a held value the control cannot unchoose at its place, whatever else is picked', () => {
		expect(pickChoiceValues(options, [1, 3], ['1'], false)).toEqual([1, 3]);
		expect(pickChoiceValues(options, [1, 3], ['two', '1'], false)).toEqual(['two', 3, 1]);
		expect(pickChoiceValues(options, [1, 3], [], false)).toEqual([3]);
	});

	test('writes no key that no enabled option holds', () => {
		expect(pickChoiceValues(options, [], ['3', 'gone'], false)).toEqual([]);
	});

	test('writes nothing the control could unchoose and no longer holds', () => {
		expect(pickChoiceValues(options, [1, 'two'], [], false)).toEqual([]);
	});
});

describe('hasSettledOptions', () => {
	test('is true for options written in the config and for a derivation whose result is ready', () => {
		expect(hasSettledOptions({})).toBe(true);
		expect(hasSettledOptions({ derived: {} })).toBe(true);
		expect(hasSettledOptions({ derived: { options: { status: 'ready', value: options } } })).toBe(true);
	});

	test.each([
		{ status: 'idle', reason: 'absent' },
		{ status: 'pending', value: undefined },
		{ status: 'error', value: undefined, issues: [] },
	] as const)('is false for a derivation whose result is $status', (result) => {
		expect(hasSettledOptions({ derived: { options: result } })).toBe(false);
	});
});
