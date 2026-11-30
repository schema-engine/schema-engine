import '@ecopages/radiant/client/install-hydrator';
import '@ecopages/radiant-ui/radiant-ui-core.css';
import '@ecopages/radiant-ui/themes/default';
import '@ecopages/radiant-ui/styles.css';
import { afterEach, expect, test } from 'vitest';
import { mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

test('a number shows its stepper buttons alone, because Radiant UI hides the input native spin buttons', async () => {
	const { host } = await mountField({ $type: 'number', id: 'qty', name: 'qty', label: 'Quantity' });
	const input = host.querySelector<HTMLInputElement>('se-field input[type="number"]')!;

	expect(host.querySelectorAll('se-field .rui-number-field__stepper')).toHaveLength(2);
	await expect.poll(() => getComputedStyle(input).appearance).toBe('textfield');
});
