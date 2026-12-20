import { createFormEngine } from '@schema-engine/forms';
import { type FormRendererElement } from '@schema-engine/forms-radiant';
import { afterEach, expect, test } from 'vitest';
import { formEngine } from './form-engine-setup';
import { installPreviewEngineBinding } from './preview-engine-binding';

afterEach(() => {
	document.body.replaceChildren();
});

test('binds the docs engine to a renderer that has none and leaves the engine of one that has its own', async () => {
	document.body.innerHTML = '<se-form-renderer></se-form-renderer><se-form-renderer></se-form-renderer>';
	const [owner, bare] = [...document.querySelectorAll<FormRendererElement>('se-form-renderer')];
	const own = createFormEngine({ elements: [] });
	owner!.engine = own;
	const before = bare!.engine;

	installPreviewEngineBinding();
	await expect.poll(() => bare!.engine).toBe(formEngine);

	expect(before).toBeNull();
	expect(owner!.engine).toBe(own);
});
