import { jsx, type JsxRenderable } from '@ecopages/jsx/jsx-runtime';
import {
	type FormEngineRuntime as FormEngine,
	type FieldScope,
	composeElementKeys,
	composeFieldId,
	composeFieldName,
	type NormalizedElementConfig,
} from '@schema-engine/forms';
import { FormElement } from './field-renderer.js';
import { peekRenderScope } from '../../contexts/form-engine-owner.js';
import type { ConstraintEvaluationContext } from './render-registered-element.js';

export interface FormElementsProps {
	elements: ReadonlyArray<NormalizedElementConfig>;
	engine?: FormEngine;
	class?: string;
	style?: Record<string, string | number | undefined>;
	initialValues?: Record<string, unknown>;
	values?: Record<string, unknown>;
	namePrefix?: string;
	nameStrategy?: FieldScope['nameStrategy'];
	instanceId?: string;
	constraintContext?: ConstraintEvaluationContext;
}

export function FormElements({
	elements,
	engine,
	class: className,
	style,
	initialValues,
	values,
	namePrefix,
	nameStrategy,
	instanceId,
	constraintContext,
}: FormElementsProps): JsxRenderable {
	const around = peekRenderScope();
	const scope: FieldScope = { namePrefix, nameStrategy, instanceId };
	const keys = composeElementKeys(elements, scope);

	return elements.map((element, index) =>
		jsx(FormElement, {
			key: keys[index],
			config: element,
			constraintContext: constraintContext ?? {
				values: around.values,
				initialValues: around.initialValues,
				rowIds: around.rowIds,
			},
			engine,
			name: composeFieldName(element, scope),
			scopePath: namePrefix,
			id: composeFieldId(element, scope),
			instanceId,
			initialValues,
			values,
			class: className,
			style,
		}),
	);
}
