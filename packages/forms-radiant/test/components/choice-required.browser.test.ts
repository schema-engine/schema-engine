import { afterEach, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { containerOf, mountField } from './mount-field';

afterEach(() => document.body.replaceChildren());

const options = [
	{ value: 'email', label: 'Email' },
	{ value: 'sms', label: 'SMS' },
];
const required = [{ $type: 'required', message: 'Choose one' }];

test('a required checkbox group puts no aria-required on its group, whose role takes none, and is described as required', async () => {
	const { host } = await mountField({
		$type: 'checkbox-group',
		id: 'contact',
		name: 'contact',
		label: 'Contact',
		options,
		rules: required,
	});

	const group = page.getByRole('group', { name: 'Contact *' });
	await expect.element(group).toHaveAccessibleDescription('Required');
	expect(group.element().hasAttribute('aria-required')).toBe(false);
	expect(host.querySelectorAll('[aria-required]')).toHaveLength(0);
});

test('a required checkbox group with a description and an error is described by all three', async () => {
	const { field } = await mountField({
		$type: 'checkbox-group',
		id: 'contact',
		name: 'contact',
		label: 'Contact',
		description: 'How to reach you',
		options,
		rules: required,
	});
	const group = page.getByRole('group', { name: 'Contact *' });

	await containerOf(field).validate();

	await expect.element(group).toHaveAccessibleDescription('How to reach you Choose one Required');
});

test('a checkbox group that is not required is not described as required', async () => {
	await mountField({ $type: 'checkbox-group', id: 'contact', name: 'contact', label: 'Contact', options });

	await expect.element(page.getByRole('group', { name: 'Contact' })).not.toHaveAccessibleDescription();
});

test('a required radio group announces aria-required on its radiogroup', async () => {
	await mountField({
		$type: 'radio',
		id: 'contact',
		name: 'contact',
		label: 'Contact',
		options,
		rules: required,
	});

	const group = page.getByRole('radiogroup', { name: 'Contact *' });
	await expect.element(group).toBeInTheDocument();
	await expect.poll(() => group.element().getAttribute('aria-required')).toBe('true');
});

test('a checkbox group with an error marks each checkbox invalid, not its group, and clears them when it is valid again', async () => {
	const { host, field } = await mountField({
		$type: 'checkbox-group',
		id: 'contact',
		name: 'contact',
		label: 'Contact',
		options,
		rules: required,
	});
	const group = host.querySelector('[role="group"]')!;
	const boxes = () => [...host.querySelectorAll('input[type="checkbox"]')];

	await containerOf(field).validate();

	await expect.poll(() => boxes().map((box) => box.getAttribute('aria-invalid'))).toEqual(['true', 'true']);
	expect(group.hasAttribute('aria-invalid')).toBe(false);

	containerOf(field).setValue('contact', ['email']);
	await containerOf(field).validate();

	await expect.poll(() => boxes().map((box) => box.hasAttribute('aria-invalid'))).toEqual([false, false]);
});
