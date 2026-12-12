import { expect, test } from 'vitest';
import { absoluteUrl, normalizeSiteOrigin } from './site-meta';

const origin = 'http://localhost:3000';

test('absoluteUrl normalizes origin and pathname', () => {
	expect(absoluteUrl('/', origin)).toBe('http://localhost:3000/');
	expect(absoluteUrl('/docs/schema-engine/introduction', origin)).toBe(
		'http://localhost:3000/docs/schema-engine/introduction',
	);
	expect(absoluteUrl('docs/schema-engine/introduction', `${origin}/`)).toBe(
		'http://localhost:3000/docs/schema-engine/introduction',
	);
	expect(absoluteUrl('/docs/schema-engine/introduction')).toMatch(/\/docs\/schema-engine\/introduction$/);
	expect(normalizeSiteOrigin(`${origin}/`)).toBe(origin);
});
