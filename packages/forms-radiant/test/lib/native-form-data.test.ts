import { expect, test } from 'vitest';
import { replaceFormData } from '@/lib/native-form-data';

test('replaces everything the form held and keeps the entries it is told to', () => {
	const data = new FormData();
	data.append('stale', '1');
	data.append('name', 'old');
	replaceFormData(data, { name: 'Ada' }, [{ name: '_csrf', value: 'tok' }]);
	expect([...data.entries()]).toEqual([
		['name', 'Ada'],
		['_csrf', 'tok'],
	]);
});
