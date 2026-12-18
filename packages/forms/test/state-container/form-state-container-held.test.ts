import { describe, expect, test } from 'vitest';
import { containerOptions } from '@/testing/form-state-container-conformance';
import { markNormalizedElementConfig } from '@/lib/normalized-form-config';
import type { ElementConfig } from '@/schemas/field-config';
import { createDefaultValidationRegistry } from '@/schemas/validation';
import { createFormStateContainer } from '@/state-container/create-form-state-container';
import type { FormStateContainer } from '@/state-container/types';

const element = (config: Record<string, unknown>, containerKind?: 'array' | 'object') =>
	markNormalizedElementConfig(config as unknown as ElementConfig, containerKind);

const form = (defaults: Record<string, unknown> = { team: 'support', name: '' }): FormStateContainer =>
	createFormStateContainer(
		containerOptions({
			registry: createDefaultValidationRegistry(),
			elements: [element({ $type: 'input', name: 'team' }), element({ $type: 'input', name: 'name' })],
			defaults,
		}),
	);

const pending = { team: { type: 'loadPending', params: { tag: 'se-combobox' } } };

describe('held facts: what a host reports about a control it cannot read yet', () => {
	test('block validate and checkValidity, and show as the field error', async () => {
		const container = form();

		container.reportNative(pending, { held: true });

		expect(await container.checkValidity()).toBe(false);
		await expect(container.validate()).resolves.toEqual({ outcome: 'invalid' });
		expect(container.getSnapshot().errors['team']).toMatchObject({ type: 'loadPending', source: 'native' });
	});

	test('are not withdrawn by the control channel, which reports null for a control it finds valid', async () => {
		const container = form();
		container.reportNative(pending, { held: true });

		container.reportNative({ team: null });

		expect(await container.checkValidity()).toBe(false);
	});

	test('are withdrawn by the host that reported them, and by nobody else', async () => {
		const container = form();
		container.reportNative(pending, { held: true });

		container.reportNative({ team: null }, { held: true });

		expect(await container.checkValidity()).toBe(true);
	});

	test('keep the control channel own fact apart, and show first', async () => {
		const container = form();
		container.reportNative({ team: { type: 'valueMissing' } });
		container.reportNative(pending, { held: true });
		await container.validate();
		expect(container.getSnapshot().errors['team']).toMatchObject({ type: 'loadPending' });

		container.reportNative({ team: null }, { held: true });
		expect(await container.checkValidity()).toBe(false);
		await container.validate();
		expect(container.getSnapshot().errors['team']).toMatchObject({ type: 'valueMissing' });
	});

	test('are dropped when the value they describe changes', async () => {
		const container = form();
		container.reportNative(pending, { held: true });

		container.setValue('team', 'news');

		expect(await container.checkValidity()).toBe(true);
	});

	test('are cleared by a reset', async () => {
		const container = form();
		container.reportNative(pending, { held: true });

		container.reset();

		expect(await container.checkValidity()).toBe(true);
	});

	test('move with their row', async () => {
		const container = createFormStateContainer(
			containerOptions({
				registry: createDefaultValidationRegistry(),
				elements: [
					element(
						{
							$type: 'arrayElements',
							name: 'rows',
							elements: [
								{ $type: 'input', name: 'team' },
								{ $type: 'input', name: 'label' },
							],
						},
						'array',
					),
				],
				defaults: {
					rows: [
						{ team: 'a', label: '' },
						{ team: 'b', label: '' },
					],
				},
			}),
		);
		container.reportNative({ 'rows.0.team': { type: 'loadPending' } }, { held: true });

		container.fieldArray('rows').swap(0, 1);
		await container.validate();

		expect(container.getSnapshot().errors['rows.1.team']).toMatchObject({ type: 'loadPending' });
		expect(container.getSnapshot().errors['rows.0.team']).toBeUndefined();
	});

	test('ignore a path no field has, and refuse a reserved path, as the control channel does', () => {
		const container = form();

		expect(() => container.reportNative({ 'nothing.here': { type: 'loadPending' } }, { held: true })).not.toThrow();
		expect(() => container.reportNative({ __x: null }, { held: true })).toThrow();
	});
});
