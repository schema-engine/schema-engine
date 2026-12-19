import { createRoot } from '@ecopages/jsx/client';
import { expect, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRenderer } from '@/components/internals/form-renderer';
import { createRadiantFormEngine } from '@/registries/builder-registry';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf, fieldOf, isFieldDisabled } from './mount-field';

const engine = createRadiantFormEngine({ elements: schemaFormRegistrations });

const when = ($type: string, value: string) => [{ field: 'kind', operator: 'equals', value, $type }];

test('a form moved in the document keeps following its constraints and its rows', async () => {
	const host = document.createElement('div');
	document.body.append(host);
	const root = createRoot(host);
	onTestFinished(() => {
		root.unmount();
		host.remove();
	});
	const config = engine.validateForm({
		id: 'moved',
		steps: [
			{
				id: 'main',
				title: 'Main',
				elements: [
					{
						$type: 'arrayElements',
						id: 'people',
						name: 'people',
						elements: [
							{ $type: 'input', id: 'kind', name: 'kind' },
							{ $type: 'input', id: 'vat', name: 'vat', constraints: when('show', 'org') },
							{ $type: 'input', id: 'code', name: 'code', constraints: when('disable', 'lock') },
						],
					},
				],
			},
		],
	});
	root.render(FormRenderer({ config, engine, defaultValues: { people: [{ kind: 'person' }] } }));
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const container = containerOf(form.host);
	const vatHidden = () => host.querySelector<HTMLElement>('[data-se-constraint-field="people.0.vat"]')?.hidden;
	await expect.poll(vatHidden).toBe(true);

	host.remove();
	document.body.append(host);

	container.setValue('people.0.kind', 'org');
	await expect.poll(vatHidden).toBe(false);
	container.setValue('people.0.kind', 'lock');
	await expect.poll(() => isFieldDisabled(fieldOf(host, 'people.0.code'))).toBe(true);
	container.fieldArray('people').append({ kind: 'person' });
	await expect.poll(() => host.querySelectorAll('[data-se-row-id]')).toHaveLength(2);
	host.querySelector<HTMLButtonElement>('.se-form-array__add')!.click();
	await expect.poll(() => host.querySelectorAll('[data-se-row-id]')).toHaveLength(3);
});
