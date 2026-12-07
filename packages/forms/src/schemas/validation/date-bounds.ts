import * as z from 'zod/mini';
import { MaxDateRuleSchema, MinDateRuleSchema } from './types.js';
import type { MaxDateRule, MinDateRule, ValidationRegistration } from './types.js';

type DateBoundRule = MinDateRule | MaxDateRule;

const isoDate = z.iso.date();

/**
 * The UTC midnight of a calendar date, with `month` counted from 0 and an overflowing month or day carried over.
 *
 * @remarks `setUTCFullYear` rather than `Date.UTC`, which reads a year below 100 as 19xx.
 */
function utcDate(year: number, month: number, day: number): Date {
	const date = new Date(0);
	date.setUTCFullYear(year, month, day);
	return date;
}

/**
 * The calendar date a value names, or `undefined` when it is not an ISO date (`YYYY-MM-DD`).
 *
 * @remarks Anything else, a `Date` instance included, is the `date` rule's to report.
 */
function calendarDate(value: unknown): Date | undefined {
	if (typeof value !== 'string' || !z.safeParse(isoDate, value).success) return undefined;
	const [year, month, day] = value.split('-').map(Number) as [number, number, number];
	return utcDate(year, month - 1, day);
}

/**
 * The bound of a rule: today's date in its time zone, moved by its offset.
 *
 * @remarks
 * Today is read from the clock at each check, so a schema built yesterday checks against today. The calendar date
 * is taken in the rule's `timeZone`, UTC when absent, and never in the runtime's own zone, so a browser and a server
 * that check the same value at the same moment agree. Months and years move on the calendar, then the day is clamped
 * to the last of the month it lands in (29 February minus 18 years is 28 February), as Temporal's `constrain` does.
 */
function boundOf(rule: DateBoundRule): Date {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: rule.timeZone ?? 'UTC',
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
	}).formatToParts(new Date());
	const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((entry) => entry.type === type)?.value);
	const [year, month, day] = [part('year'), part('month') - 1, part('day')];
	const offset = rule.offset ?? 0;

	if ((rule.unit ?? 'days') === 'days') return utcDate(year, month, day + offset);
	const first = utcDate(year, month + offset * (rule.unit === 'years' ? 12 : 1), 1);
	const lastDay = utcDate(first.getUTCFullYear(), first.getUTCMonth() + 1, 0).getUTCDate();
	return utcDate(first.getUTCFullYear(), first.getUTCMonth(), Math.min(day, lastDay));
}

/** The ISO date of a UTC midnight: `YYYY-MM-DD`, or the expanded form (`+012026-06-15`) for a year past 9999 or before 0. */
const isoOf = (date: Date) => date.toISOString().replace(/T.*$/, '');

/**
 * A rule that bounds a date by today: `minDate` keeps it on or after the bound, `maxDate` on or before it.
 *
 * @remarks
 * Inclusive, as the native `min` and `max` of a date input are, and its issue names the bound as they do (`min` or
 * `max`, an ISO date) beside the `offset` and `unit` it was moved by, so a formatter can say "on or after 7 December"
 * or "at least 18 years ago". A `date` category rule, so an empty value passes; a value that is not an ISO date passes
 * too, and the `date` rule reports it.
 */
function dateBoundValidation<TRule extends DateBoundRule>(
	$type: TRule['$type'],
	schema: ValidationRegistration<TRule>['schema'],
	description: string,
	bound: 'min' | 'max',
): ValidationRegistration<TRule> {
	return {
		$type,
		schema,
		metadata: { name: bound === 'min' ? 'Earliest date' : 'Latest date', description },
		category: 'date',
		params: (rule) => ({ [bound]: isoOf(boundOf(rule)), offset: rule.offset ?? 0, unit: rule.unit ?? 'days' }),
		handler: (rule) =>
			z.unknown().check(
				z.refine((value) => {
					const date = calendarDate(value);
					if (date === undefined) return true;
					const limit = boundOf(rule).getTime();
					return bound === 'min' ? date.getTime() >= limit : date.getTime() <= limit;
				}, rule.message),
			),
	};
}

export const minDateValidation = dateBoundValidation<MinDateRule>(
	'minDate',
	MinDateRuleSchema,
	'The ISO date is on or after today, in `timeZone` (UTC when absent), moved by `offset` `unit`s.',
	'min',
);

export const maxDateValidation = dateBoundValidation<MaxDateRule>(
	'maxDate',
	MaxDateRuleSchema,
	'The ISO date is on or before today, in `timeZone` (UTC when absent), moved by `offset` `unit`s.',
	'max',
);
