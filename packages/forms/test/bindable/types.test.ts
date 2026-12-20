import { describe, expectTypeOf, test } from 'vitest';
import type { DerivedResult } from '@/derivations/types';
import { defineStatic } from '@/types';
import * as z from 'zod/mini';
import { BaseStaticSchema } from '@/schemas/base-field';
import { chart } from './elements';

describe('what a render of a bindable element receives', () => {
	test('has the resolved props and a derived map of the bindable keys only', () => {
		type Props = Parameters<typeof chart.render>[0];
		expectTypeOf<Props['derived']>().toEqualTypeOf<{ readonly data?: DerivedResult }>();
		expectTypeOf<Props['data']>().toEqualTypeOf<{ year: number; capital: number }[] | undefined>();
	});

	test('an element that lists no bindable key receives no derived map', () => {
		const plain = defineStatic({
			$type: 'plain',
			metadata: { name: 'Plain', category: 'content' },
			schema: z.extend(BaseStaticSchema, { $type: z.literal('plain') }),
			render: (props) => props,
		});
		expectTypeOf<Parameters<typeof plain.render>[0]>().not.toHaveProperty('derived');
	});

	test('a key the schema lacks gets render no derived results', () => {
		defineStatic({
			$type: 'plain',
			metadata: { name: 'Plain', category: 'content' },
			schema: z.extend(BaseStaticSchema, { $type: z.literal('plain') }),
			bindable: ['colour'],
			render: (props) => {
				expectTypeOf(props).not.toHaveProperty('derived');
				return null;
			},
		});
	});
});
