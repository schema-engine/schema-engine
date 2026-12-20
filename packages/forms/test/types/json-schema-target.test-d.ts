import { describe, expectTypeOf, it } from 'vitest';
import type { JSONSchemaTarget } from '@schema-engine/registry';
import { generateActionConfigSchema, generateFormConfigSchema, generateJSONSchemaCollection } from '@/json-schema';

describe('the target of the JSON Schema export', () => {
	it('is the registry JSONSchemaTarget in all three generators', () => {
		expectTypeOf<NonNullable<Parameters<typeof generateFormConfigSchema>[1]>['target']>().toEqualTypeOf<
			JSONSchemaTarget | undefined
		>();
		expectTypeOf<NonNullable<Parameters<typeof generateJSONSchemaCollection>[1]>['target']>().toEqualTypeOf<
			JSONSchemaTarget | undefined
		>();
		expectTypeOf<NonNullable<Parameters<typeof generateActionConfigSchema>[2]>['target']>().toEqualTypeOf<
			JSONSchemaTarget | undefined
		>();
	});

	it('refuses the Zod spellings', () => {
		type FormConfigOptions = NonNullable<Parameters<typeof generateFormConfigSchema>[1]>;
		type CollectionOptions = NonNullable<Parameters<typeof generateJSONSchemaCollection>[1]>;

		// @ts-expect-error the older Zod spelling of draft-07 is not a target
		const draft7: FormConfigOptions = { target: 'draft-7' };
		// @ts-expect-error the older Zod spelling of draft-04 is not a target
		const draft4: CollectionOptions = { target: 'draft-4' };

		expectTypeOf(draft7).toBeObject();
		expectTypeOf(draft4).toBeObject();
	});
});
