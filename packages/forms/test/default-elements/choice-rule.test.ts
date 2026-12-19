import { describe, expect, test } from 'vitest';
import { choiceValueOf, findChoiceOption, hasSettledOptions, isSameChoice, pickChoiceValues } from '@/index';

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

describe('choiceValueOf', () => {
	test('is the value the option of a key declares, so a number stays a number', () => {
		expect(choiceValueOf(options, '1')).toBe(1);
		expect(choiceValueOf(options, 'two')).toBe('two');
	});

	test('leaves a key no option has as it is', () => {
		expect(choiceValueOf(options, 'four')).toBe('four');
	});

	test('reads a value of any type an option declares', () => {
		expect(choiceValueOf([{ value: false }], 'false')).toBe(false);
	});
});

describe('pickChoiceValues', () => {
	test.each([true, false])('writes each pick as its option declares it (settled: %s)', (settled) => {
		expect(pickChoiceValues(options, ['1'], ['1', 'two'], settled)).toEqual([1, 'two']);
	});

	test('leaves out what a settled list lacks or disables', () => {
		expect(pickChoiceValues(options, [3, 'gone'], [3, 'gone', 'two'], true)).toEqual(['two']);
	});

	test('keeps, while the list is not settled, what it lacks or disables as the form holds it', () => {
		expect(pickChoiceValues(options, ['3', 7], ['3', '7', 'two'], false)).toEqual(['3', 7, 'two']);
	});

	test('writes nothing the control no longer holds', () => {
		expect(pickChoiceValues(options, [3, 'gone', 1], ['1'], false)).toEqual([1]);
	});
});

describe('hasSettledOptions', () => {
	test('is true for options written in the config and for a derivation whose result is ready', () => {
		expect(hasSettledOptions({ options })).toBe(true);
		expect(hasSettledOptions({ options, derived: {} })).toBe(true);
		expect(hasSettledOptions({ options, derived: { options: { status: 'ready' } } })).toBe(true);
	});

	test.each(['idle', 'pending', 'error'])('is false for a derivation whose result is %s', (status) => {
		expect(hasSettledOptions({ options: [], derived: { options: { status } } })).toBe(false);
	});
});
