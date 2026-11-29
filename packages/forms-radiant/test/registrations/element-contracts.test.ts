import { defaultElementContracts } from '@schema-engine/forms/default-elements';
import { describe, expect, test } from 'vitest';
import { createRadiantFormEngine } from '@/registries';
import { schemaFormRegistrations } from '@/registrations';

/** The value declaration of a registration or a contract; a container or a static element has none. */
const valueOf = (registration: object | undefined): unknown =>
	registration !== undefined && 'value' in registration ? registration.value : undefined;

describe('the Radiant elements', () => {
	test('bind every element contract but the phone input, in the order of the contracts', () => {
		expect(schemaFormRegistrations).toHaveLength(17);
		expect(schemaFormRegistrations.map((registration) => registration.$type)).toEqual(
			defaultElementContracts.keys().filter((type) => type !== 'phone-input'),
		);
	});

	test('keep the phone input contract with the contracts, and leave its registration to the app', () => {
		expect(defaultElementContracts.keys()).toContain('phone-input');
		expect(schemaFormRegistrations.map((registration) => registration.$type)).not.toContain('phone-input');
	});

	test('share the schema, the value declaration and the metadata of each contract', () => {
		for (const contract of defaultElementContracts.all().filter(({ $type }) => $type !== 'phone-input')) {
			const registration = schemaFormRegistrations.find(({ $type }) => $type === contract.$type);

			expect(registration?.schema, contract.$type).toBe(contract.schema);
			expect(registration?.metadata, contract.$type).toBe(contract.metadata);
			expect(registration?.kind, contract.$type).toBe(contract.kind);
			expect(valueOf(registration), contract.$type).toBe(valueOf(contract));
			expect(typeof registration?.render, contract.$type).toBe('function');
		}
	});

	test('carry no validation rule, so the phone rule stays the core one until an app registers its own', () => {
		expect(schemaFormRegistrations.filter((registration) => 'validations' in registration)).toEqual([]);
	});

	test('reject a form with a phone input until the app registers the copy', () => {
		const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });
		const formWith = ($type: string) => ({
			id: 'contact',
			steps: [{ id: 'main', title: 'Main', elements: [{ $type, id: 'phone', name: 'phone', label: 'Phone' }] }],
		});

		expect(engine.safeValidateForm(formWith('input')).success).toBe(true);
		const result = engine.safeValidateForm(formWith('phone-input'));
		expect(result.success).toBe(false);
		expect(JSON.stringify(result)).toContain('phone-input');
	});
});
