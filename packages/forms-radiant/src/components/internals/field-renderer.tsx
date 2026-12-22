import type { JsxRenderable } from '@ecopages/jsx/jsx-runtime';
import type { NormalizedElementConfig, FormEngineRuntime as FormEngine } from '@schema-engine/forms';
import { renderRegisteredElement } from './render-registered-element.js';
import { resolveFormEngine } from '../../contexts/resolve-form-engine.js';
import type { ConstraintEvaluationContext } from './render-registered-element.js';

export interface FormElementProps {
	/**
	 * Element from a normalized form or `engine.validateElement`.
	 * This host does not re-parse registration schemas.
	 */
	config: NormalizedElementConfig;
	engine?: FormEngine;
	name?: string;
	/** Path of the enclosing array row or object, which an element without a name resolves its sibling references in. */
	scopePath?: string;
	id?: string;
	instanceId?: string;
	initialValues?: Record<string, unknown>;
	values?: Record<string, unknown>;
	class?: string;
	constraintContext?: ConstraintEvaluationContext;
	style?: Record<string, string | number | undefined>;
}

export { renderRegisteredElement } from './render-registered-element.js';

export function FormElement({
	config,
	engine,
	name,
	scopePath,
	id,
	instanceId,
	initialValues,
	values,
	class: className,
	style,
	constraintContext,
}: FormElementProps): JsxRenderable {
	const resolvedEngine = resolveFormEngine(undefined, engine);
	if (!resolvedEngine) {
		throw new Error(`Cannot render form element '${config.$type}' without a FormEngine.`);
	}

	return renderRegisteredElement(
		config,
		resolvedEngine,
		{ name, id, instanceId },
		{
			values: values ?? constraintContext?.values ?? initialValues ?? {},
			initialValues: initialValues ?? constraintContext?.initialValues,
			rowIds: constraintContext?.rowIds,
			participation: constraintContext?.participation,
			fieldPath: name ?? constraintContext?.fieldPath,
			scopePath: scopePath ?? constraintContext?.scopePath,
		},
		{ className, style },
	);
}
