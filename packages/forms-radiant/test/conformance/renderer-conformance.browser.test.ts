import '@ecopages/radiant/client/install-hydrator';
import { expect } from 'vitest';
import type { FormInstanceElement } from '@/components/form-instance.script';
import { FormController } from '@/adapters/radiant/controller';
import { createRoot } from '@ecopages/jsx/client';
import * as z from 'zod/mini';
import { defineInput, createFormEngine } from '@schema-engine/forms';
import {
	rendererConformance,
	conformanceAction,
	conformanceInputAxes,
	conformanceLayout,
	customArrayType,
} from '../../../../test-utils/renderer-conformance';
import { FormArrayElements } from '@/elements/inputs/form-array-elements';
import { ArrayElementConfigSchema, type ArrayElementsProps } from '@/elements/inputs/form-array-elements.types';
import { FormRenderer } from '@/components/internals/form-renderer';
import { schemaFormRegistrations } from '@/registrations';
import { radiantRecipes } from '@/recipes';
import '@/styles/appearance.css';
import '@/styles/hosts.css';
import { InputElementRegistration } from '@/elements/inputs/form-input.registration';

const CustomArrayRegistration = defineInput({
	$type: customArrayType,
	childPaths: [{ keys: ['elements'], list: true }],
	containerKind: 'array',
	schema: z.extend(ArrayElementConfigSchema, { $type: z.literal(customArrayType) }),
	metadata: { name: 'Repeater', category: 'input' },
	render: FormArrayElements as (props: Omit<ArrayElementsProps, '$type'>) => ReturnType<typeof FormArrayElements>,
});
const engine = createFormEngine({
	elements: [
		...schemaFormRegistrations,
		{ ...InputElementRegistration, appearanceAxes: conformanceInputAxes },
		CustomArrayRegistration,
	],
	recipes: radiantRecipes,
	actions: [conformanceAction],
	layout: conformanceLayout,
});

rendererConformance(async ({ config, ...props }) => {
	const host = document.createElement('div');

	document.body.append(host);
	const root = createRoot(host);
	const renderConfig = (next: typeof config) =>
		root.render(FormRenderer({ ...props, config: engine.validateForm(next), engine }));
	renderConfig(config);
	const form = new FormController(host.querySelector('rui-form')!);
	await expect.poll(() => form.container).toBeTruthy();
	return {
		host,
		cleanup: () => {
			root.unmount();
			host.remove();
		},
		update: async (next) => renderConfig(next),
		container: () => new FormController(host.querySelector('rui-form')!).container,
		submission: () => host.querySelector<FormInstanceElement>('se-form-instance')?.getContextValue().submission,
	};
});
