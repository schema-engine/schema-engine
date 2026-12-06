/**
 * Shared browser assertions that a host's own rules win over the layout theme sheet a renderer injects.
 *
 * @remarks
 * The theme sheet sits in the `schema-engine` cascade layer, so a host rule that is unlayered, or in a layer the
 * host lists after `schema-engine`, beats it on the same element. The form is authored once here and measured
 * the same way in both renderers. Each case appends its host stylesheet to the head before mounting, where an app's
 * own stylesheets sit, and the renderer puts the theme sheet wherever it does in an app.
 */
import { afterEach, describe, expect, test } from 'vitest';
import type { FormConfigView } from '@schema-engine/forms';
import type { ConformanceMount } from './renderer-conformance';

/**
 * A 12-column step with an email field that spans the row under a loose block margin, a phone field hidden at every
 * width, and a submit button that sets no placement, each with a host class.
 */
const hostCascadeForm: FormConfigView = {
	id: 'host-cascade',
	grid: { columns: 12 },
	steps: [
		{
			id: 'main',
			title: 'Main',
			elements: [
				{
					$type: 'input',
					id: 'email',
					name: 'email',
					label: 'Email',
					className: 'host-field',
					grid: { span: 12, marginBlockStart: 'loose' },
				},
				{
					$type: 'input',
					id: 'phone',
					name: 'phone',
					label: 'Phone',
					className: 'host-phone',
					grid: { responsive: { default: { hidden: true } } },
				},
				{ $type: 'submit', id: 'submit', name: 'hostCascadeSubmit', label: 'Send', className: 'host-submit' },
			],
		},
	],
};

const HOST_RULES = '.host-field,.host-phone{display:flex;flex-direction:column;gap:7px}.host-submit{grid-column:1/-1}';

/** The outermost element with the class, which is the one the grid places. */
function placed(host: HTMLElement, className: string): HTMLElement {
	const element = host.querySelector<HTMLElement>(`.${className}`);
	if (!element) throw new Error(`No element with the class ${className}.`);
	return element;
}

/**
 * Registers the host cascade scenarios for a renderer.
 *
 * @param mount The renderer's mount, as the conformance suite uses it.
 */
export function hostCascadeAcceptance(mount: ConformanceMount): void {
	describe('host rules win over the layout theme sheet', () => {
		let cleanup: (() => void) | undefined;
		let stylesheet: HTMLStyleElement | undefined;
		afterEach(() => {
			cleanup?.();
			cleanup = undefined;
			stylesheet?.remove();
			stylesheet = undefined;
		});
		const render = async (hostCss: string) => {
			stylesheet = document.createElement('style');
			stylesheet.textContent = hostCss;
			document.head.append(stylesheet);
			const view = await mount({ config: hostCascadeForm });
			cleanup = view.cleanup;
			const grid = view.host.querySelector<HTMLElement>('.se-grid');
			if (!grid) throw new Error('The form rendered no grid.');
			return {
				grid,
				email: placed(view.host, 'host-field'),
				phone: placed(view.host, 'host-phone'),
				submit: placed(view.host, 'host-submit'),
			};
		};

		test.each([
			[
				'in @layer components, listed after schema-engine',
				`@layer schema-engine, components;@layer components{${HOST_RULES}}`,
			],
			['unlayered', HOST_RULES],
		])('a host rule %s sets the display of a field and the placement of the submit button', async (_label, css) => {
			const { grid, email, submit } = await render(css);
			expect(email.classList.contains('se-grid-item')).toBe(true);
			expect(getComputedStyle(email).display).toBe('flex');
			expect(getComputedStyle(email).rowGap).toBe('7px');
			expect(submit.getBoundingClientRect().width).toBe(grid.getBoundingClientRect().width);
		});

		test('a reset in a layer listed before schema-engine leaves the block margin a field sets in its grid config', async () => {
			const { email } = await render('@layer base, schema-engine, components;@layer base{*{margin:0}}');
			expect(getComputedStyle(email).marginTop).toBe('24px');
		});

		test('a field its grid config hides stays hidden over a host rule that sets its display', async () => {
			const { phone } = await render(HOST_RULES);
			expect(phone.classList.contains('se-grid-item')).toBe(true);
			expect(getComputedStyle(phone).display).toBe('none');
		});
	});
}
