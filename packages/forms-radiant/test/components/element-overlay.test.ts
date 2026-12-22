import { expect, test } from 'vitest';
import { applyElementOverlay, overlayOf } from '@/components/internals/element-overlay';

const authored = { $type: 'hinted', id: 'own', name: 'own', hint: { $from: 'loud' } };

test.each([
	['a bigint', 12n],
	['a Date', new Date('2026-12-18T00:00:00Z')],
	['a class instance', new Intl.NumberFormat('en-US')],
	['a function', () => 'start'],
])('the overlay leaves out a start value that is %s, since JSON cannot give it back', (_, start) => {
	const overlay = overlayOf(authored, { ...authored, defaultValue: start, disabled: true }, ['hint']);
	expect(() => JSON.stringify(overlay)).not.toThrow();
	expect(overlay).toEqual({ set: { disabled: true }, unset: [] });
});

test('the overlay keeps plain data, and a bound key stays with the result', () => {
	const rendered = { ...authored, defaultValue: { rows: [1, 'two', null, true] }, hint: 'start', name: 'rows.0.own' };
	const overlay = overlayOf(authored, rendered, ['hint']);
	expect(JSON.parse(JSON.stringify(overlay))).toEqual({
		set: { defaultValue: { rows: [1, 'two', null, true] }, name: 'rows.0.own' },
		unset: [],
	});
	expect(applyElementOverlay({ ...authored, hint: 'resolved' }, overlay)).toMatchObject({
		hint: 'resolved',
		name: 'rows.0.own',
	});
});
