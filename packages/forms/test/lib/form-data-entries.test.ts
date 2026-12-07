import { expect, test } from 'vitest';
import { formDataEntries } from '@/lib/form-data-entries';

test('names nested values with dots, rows of records with indexes and plain arrays by repeating the name', () => {
	expect(
		formDataEntries({
			name: 'Ada',
			address: { street: 'Main', geo: { zip: '1000' } },
			contacts: [{ email: 'a@x.co', tags: ['x', 'y'] }, { email: 'b@x.co' }],
			tags: ['a', 'b'],
			age: 3,
			agreed: true,
			declined: false,
			skipped: null,
			missing: undefined,
			none: [],
			blank: '',
			at: new Date('2026-01-02T03:04:05.000Z'),
			days: [new Date('2026-01-03T00:00:00.000Z')],
			nothing: {},
		}),
	).toEqual([
		['name', 'Ada'],
		['address.street', 'Main'],
		['address.geo.zip', '1000'],
		['contacts.0.email', 'a@x.co'],
		['contacts.0.tags', 'x'],
		['contacts.0.tags', 'y'],
		['contacts.1.email', 'b@x.co'],
		['tags', 'a'],
		['tags', 'b'],
		['age', '3'],
		['agreed', 'on'],
		['blank', ''],
		['at', '2026-01-02T03:04:05.000Z'],
		['days', '2026-01-03T00:00:00.000Z'],
	]);
});

test('sends each file as an entry of its own, at the top level and inside a group', () => {
	const file = new File(['x'], 'a.txt');
	expect(formDataEntries({ upload: [file, file], docs: { scans: [file] } })).toEqual([
		['upload', file],
		['upload', file],
		['docs.scans', file],
	]);
});
