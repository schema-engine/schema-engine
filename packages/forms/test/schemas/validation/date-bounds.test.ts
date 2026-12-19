import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import * as z from 'zod/mini';
import { createFormEngine } from '@/engine/create-form-engine';
import * as forms from '@/index';
import { createDebounceScope } from '@/lib/debounce';
import { markNormalizedElementConfig } from '@/lib/normalized-form-config';
import { validateFieldValue } from '@/engine/value-validation';
import {
	createDefaultValidationRegistry,
	createValidationContext,
	createZodSchemaFromRules,
} from '@/schemas/validation';
import { generateJSONSchemaCollection } from '@/json-schema';

const registry = createDefaultValidationRegistry();

type Rule = { $type: string } & Record<string, unknown>;

/** Whether `value` passes `rules`, built the way a field builds them. */
const passes = (rules: Rule[], value: unknown) =>
	z.safeParse(createZodSchemaFromRules(rules, createValidationContext(), registry), value).success;

/** Fixes the clock at `instant`, an ISO datetime with its offset. */
const at = (instant: string) => vi.setSystemTime(new Date(instant));

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('minDate and maxDate with no offset bound the date at today, inclusive', () => {
	test('maxDate: today or before', () => {
		at('2026-06-15T12:00:00Z');
		expect(passes([{ $type: 'maxDate' }], '2026-06-14')).toBe(true);
		expect(passes([{ $type: 'maxDate' }], '2026-06-15')).toBe(true);
		expect(passes([{ $type: 'maxDate' }], '2026-06-16')).toBe(false);
	});

	test('minDate: today or after', () => {
		at('2026-06-15T12:00:00Z');
		expect(passes([{ $type: 'minDate' }], '2026-06-14')).toBe(false);
		expect(passes([{ $type: 'minDate' }], '2026-06-15')).toBe(true);
		expect(passes([{ $type: 'minDate' }], '2026-06-16')).toBe(true);
	});
});

describe('an offset moves the bound by days, months or years', () => {
	beforeEach(() => at('2026-06-15T12:00:00Z'));

	test('in the past: maxDate one day back', () => {
		const rule = { $type: 'maxDate', offset: -1, unit: 'days' };
		expect(passes([rule], '2026-06-14')).toBe(true);
		expect(passes([rule], '2026-06-15')).toBe(false);
	});

	test('from tomorrow: minDate one day ahead, with days as the default unit', () => {
		const rule = { $type: 'minDate', offset: 1 };
		expect(passes([rule], '2026-06-15')).toBe(false);
		expect(passes([rule], '2026-06-16')).toBe(true);
	});

	test('days cross a month and a year', () => {
		at('2026-12-31T12:00:00Z');
		expect(passes([{ $type: 'minDate', offset: 1 }], '2026-12-31')).toBe(false);
		expect(passes([{ $type: 'minDate', offset: 1 }], '2027-01-01')).toBe(true);
	});

	test('months', () => {
		const rule = { $type: 'minDate', offset: 2, unit: 'months' };
		expect(passes([rule], '2026-08-14')).toBe(false);
		expect(passes([rule], '2026-08-15')).toBe(true);
	});

	test('months cross a year backwards', () => {
		const rule = { $type: 'maxDate', offset: -7, unit: 'months' };
		expect(passes([rule], '2025-11-15')).toBe(true);
		expect(passes([rule], '2025-11-16')).toBe(false);
	});

	test('at least 18 years ago: maxDate eighteen years back', () => {
		const rule = { $type: 'maxDate', offset: -18, unit: 'years' };
		expect(passes([rule], '2008-06-15')).toBe(true);
		expect(passes([rule], '2008-06-16')).toBe(false);
	});
});

describe('an offset that lands past the end of a month is clamped to its last day', () => {
	test('31 March minus one month is 28 February', () => {
		at('2026-03-31T12:00:00Z');
		const rule = { $type: 'maxDate', offset: -1, unit: 'months' };
		expect(passes([rule], '2026-02-28')).toBe(true);
		expect(passes([rule], '2026-03-01')).toBe(false);
	});

	test('31 January plus one month is 29 February in a leap year', () => {
		at('2028-01-31T12:00:00Z');
		const rule = { $type: 'minDate', offset: 1, unit: 'months' };
		expect(passes([rule], '2028-02-28')).toBe(false);
		expect(passes([rule], '2028-02-29')).toBe(true);
	});

	test('29 February minus 18 years is 28 February', () => {
		at('2024-02-29T12:00:00Z');
		const rule = { $type: 'maxDate', offset: -18, unit: 'years' };
		expect(passes([rule], '2006-02-28')).toBe(true);
		expect(passes([rule], '2006-03-01')).toBe(false);
	});

	test('someone born on 29 February is 18 on 1 March of a common year', () => {
		const rule = { $type: 'maxDate', offset: -18, unit: 'years' };
		at('2026-02-28T12:00:00Z');
		expect(passes([rule], '2008-02-29')).toBe(false);
		at('2026-03-01T12:00:00Z');
		expect(passes([rule], '2008-02-29')).toBe(true);
	});
});

describe('today is the date in the rule time zone, UTC when it sets none', () => {
	test('UTC by default: 23:30 in Los Angeles on 14 June is already 15 June', () => {
		at('2026-06-14T23:30:00-07:00');
		expect(passes([{ $type: 'minDate' }], '2026-06-14')).toBe(false);
		expect(passes([{ $type: 'minDate' }], '2026-06-15')).toBe(true);
	});

	test('a timeZone reads today there', () => {
		at('2026-06-14T23:30:00-07:00');
		const rule = { $type: 'minDate', timeZone: 'America/Los_Angeles' };
		expect(passes([rule], '2026-06-14')).toBe(true);
		expect(passes([rule], '2026-06-13')).toBe(false);
	});

	test('a timeZone ahead of UTC', () => {
		at('2026-06-14T20:00:00Z');
		const rule = { $type: 'maxDate', timeZone: 'Pacific/Kiritimati' };
		expect(passes([rule], '2026-06-15')).toBe(true);
		expect(passes([rule], '2026-06-16')).toBe(false);
	});

	test('the time zone of the runtime does not change the verdict', () => {
		const original = process.env.TZ;
		const rules: Rule[] = [
			{ $type: 'minDate' },
			{ $type: 'maxDate', offset: -18, unit: 'years' },
			{ $type: 'minDate', offset: 1, timeZone: 'Europe/Madrid' },
		];
		const values = ['2008-06-14', '2008-06-15', '2026-06-14', '2026-06-15', '2026-06-16'];
		const verdicts = (zone: string) => {
			process.env.TZ = zone;
			at('2026-06-14T23:30:00Z');
			return rules.map((rule) => values.map((value) => passes([rule], value)));
		};
		try {
			const server = verdicts('UTC');
			expect(verdicts('Pacific/Kiritimati')).toEqual(server);
			expect(verdicts('Pacific/Pago_Pago')).toEqual(server);
		} finally {
			process.env.TZ = original;
		}
	});

	test.each(['days', 'months', 'years'])(
		'an offset of more than 100000 %s cannot be used, so the bound is always a date',
		(unit) => {
			const rule = (offset: number): Rule => ({ $type: 'minDate', offset, unit });
			expect(registry.check(rule(100000)).ok).toBe(true);
			for (const offset of [100001, -100001, 300000]) {
				const checked = registry.check(rule(offset));
				expect(checked.ok).toBe(false);
				expect(!checked.ok && checked.issues.map(({ path }) => path)).toEqual([['offset']]);
			}
		},
	);

	test('a time zone the runtime does not know cannot be used', () => {
		const rule = { $type: 'minDate', timeZone: 'Mars/Olympus' };
		const checked = registry.check(rule);
		expect(checked.ok).toBe(false);
		expect(!checked.ok && checked.issues).toEqual([
			expect.objectContaining({
				path: ['timeZone'],
				code: 'forms/invalid-time-zone',
				params: { timeZone: 'Mars/Olympus' },
			}),
		]);
	});
});

describe('what the rule leaves to others', () => {
	beforeEach(() => at('2026-06-15T12:00:00Z'));

	test.each([undefined, null, ''])('an empty value (%j) passes', (value) => {
		expect(passes([{ $type: 'minDate', offset: 1 }], value)).toBe(true);
		expect(passes([{ $type: 'maxDate', offset: -1 }], value)).toBe(true);
	});

	test.each(['2026-02-30', 'tomorrow', '2026-06-20T10:00', 42])(
		'a value that is not an ISO date (%j) passes, for the date rule to report',
		(value) => {
			expect(passes([{ $type: 'minDate', offset: 1 }], value)).toBe(true);
			expect(passes([{ $type: 'date' }, { $type: 'minDate', offset: 1 }], value)).toBe(false);
		},
	);

	test('a required field still rejects an empty value, through required alone', () => {
		expect(passes([{ $type: 'required' }, { $type: 'minDate' }], '')).toBe(false);
	});
});

describe('the issue', () => {
	const element = (rules: Rule[]) =>
		markNormalizedElementConfig({ $type: 'input', name: 'birthday', rules } as Parameters<
			typeof markNormalizedElementConfig
		>[0]);

	const issuesFor = async (rules: Rule[], value: string) => {
		const { issues, failures } = await validateFieldValue({
			element: element(rules),
			value,
			values: { birthday: value },
			fieldPath: 'birthday',
			registry,
			debounceScope: createDebounceScope(),
		});
		expect(failures).toEqual([]);
		return issues;
	};

	test('maxDate reports the last date it allows as max, with its offset and unit', async () => {
		at('2026-06-15T12:00:00Z');
		const rules = [
			{ $type: 'maxDate', offset: -18, unit: 'years', id: 'adult', message: 'You must be 18 or older' },
		];
		expect(await issuesFor(rules, '2010-01-01')).toEqual([
			{
				type: 'maxDate',
				ruleId: 'adult',
				params: { max: '2008-06-15', offset: -18, unit: 'years' },
				message: 'You must be 18 or older',
				severity: 'error',
			},
		]);
	});

	test('minDate reports the first date it allows as min, and the defaults it applied', async () => {
		at('2026-06-15T12:00:00Z');
		expect(await issuesFor([{ $type: 'minDate', offset: 1 }], '2026-06-15')).toEqual([
			{ type: 'minDate', params: { min: '2026-06-16', offset: 1, unit: 'days' }, severity: 'error' },
		]);
	});

	test('a bound past the year 9999 or before the year 0 is an expanded ISO date, whole', async () => {
		at('2026-06-15T12:00:00Z');
		expect(await issuesFor([{ $type: 'minDate', offset: 10000, unit: 'years' }], '2026-06-15')).toMatchObject([
			{ params: { min: '+012026-06-15' } },
		]);
		expect(await issuesFor([{ $type: 'maxDate', offset: -3000, unit: 'years' }], '2026-06-15')).toMatchObject([
			{ params: { max: '-000974-06-15' } },
		]);
	});

	test('the library writes no text: without a message the issue has none', async () => {
		at('2026-06-15T12:00:00Z');
		const [issue] = await issuesFor([{ $type: 'minDate' }], '2026-01-01');
		expect(issue).not.toHaveProperty('message');
	});
});

test('the JSON Schema export lists both rules with their options', () => {
	const { schemas } = generateJSONSchemaCollection(createFormEngine()) as unknown as {
		schemas: Record<string, { anyOf: Array<{ properties: Record<string, { const?: string; enum?: string[] }> }> }>;
	};
	const ruleOf = ($type: string) =>
		schemas['validation-rule']!.anyOf.find((rule) => rule.properties.$type?.const === $type);
	for (const $type of ['minDate', 'maxDate']) {
		expect(Object.keys(ruleOf($type)?.properties ?? {})).toEqual(
			expect.arrayContaining(['$type', 'offset', 'unit', 'timeZone', 'message', 'id', 'severity']),
		);
		expect(ruleOf($type)?.properties.unit?.enum).toEqual(['days', 'months', 'years']);
	}
});

test('the package entry exports both rule schemas, as it does every built-in rule', () => {
	expect(forms.MinDateRuleSchema).toBeDefined();
	expect(forms.MaxDateRuleSchema).toBeDefined();
});
