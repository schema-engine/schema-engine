import '@ecopages/radiant/client/install-hydrator';
import { expect, inject, onTestFinished, test } from 'vitest';
import { FormController } from '@/adapters/radiant/controller';
import { FormRendererElement } from '@/components/internals/form-renderer';
import { createFormEngine } from '@schema-engine/forms';
import { schemaFormRegistrations } from '@/registrations';
import { containerOf } from '../components/mount-field';
import { addressControls } from '../support/hidden-container-form';

const nestedControls = [...addressControls, 'people.0.company.vat', 'extras.0'];

const controlOf = (root: ParentNode, name: string) => root.querySelector<HTMLInputElement>(`input[name="${name}"]`);

const shown = (root: ParentNode) => nestedControls.filter((name) => controlOf(root, name)?.checkVisibility());

function parse(): HTMLElement {
	const app = document.createElement('div');
	app.innerHTML = inject('ssrHiddenContainerHtml').replaceAll('<\\/script>', '</script>');
	return app;
}

test('the server prints the fields of hidden containers, hidden', () => {
	const app = parse();

	expect(nestedControls.filter((name) => controlOf(app, name))).toEqual(nestedControls);
	expect(
		nestedControls.filter((name) => !controlOf(app, name)!.closest('se-element[hidden]')),
		'every one is inside a hidden element host',
	).toEqual([]);
});

test('hydration keeps the server fields hidden until their containers show', async () => {
	const app = parse();
	const server = nestedControls.map((name) => controlOf(app, name));
	app.querySelector<FormRendererElement>('se-form-renderer')!.engine = createFormEngine({
		elements: schemaFormRegistrations,
	});
	const seenShown = new Set<string>();
	const observer = new MutationObserver(() => {
		for (const name of shown(app)) seenShown.add(name);
	});
	observer.observe(app, { subtree: true, childList: true, attributes: true });
	const hiddenHosts = [...app.querySelectorAll('se-element[hidden], se-live-element[hidden]')];
	const hiddenAgain: string[] = [];
	const hiddenObserver = new MutationObserver((records) => {
		for (const { target, oldValue } of records) {
			if (oldValue === null && hiddenHosts.includes(target as Element))
				hiddenAgain.push((target as Element).outerHTML);
		}
	});
	hiddenObserver.observe(app, { subtree: true, attributeFilter: ['hidden'], attributeOldValue: true });
	onTestFinished(() => {
		observer.disconnect();
		hiddenObserver.disconnect();
		app.remove();
	});

	document.body.append(app);
	const form = new FormController(app.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	const container = containerOf(form.host);
	await new Promise((resolve) => setTimeout(resolve, 100));

	expect(shown(app)).toEqual([]);
	expect([...seenShown]).toEqual([]);
	expect(hiddenHosts.length).toBeGreaterThan(0);
	expect(hiddenAgain, 'no host shows for a moment and hides again').toEqual([]);
	expect(nestedControls.map((name) => controlOf(app, name))).toEqual(server);

	container.setValue('people.0.kind', 'org');
	container.setValue('mode', 'yes');
	await expect.poll(() => shown(app)).toEqual(nestedControls);

	container.setValue('people.0.kind', 'lock');
	await expect.poll(() => controlOf(app, 'people.0.code')!.disabled).toBe(true);
});
