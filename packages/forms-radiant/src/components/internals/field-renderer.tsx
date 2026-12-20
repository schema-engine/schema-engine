import type { JsxRenderable } from '@ecopages/jsx/jsx-runtime';
import {
	type NormalizedElementConfig,
	type FormEngineRuntime as FormEngine,
	composeParticipationPath,
	isFieldRequired,
} from '@schema-engine/forms';
import { gridElement } from '@schema-engine/layout';
import { renderRegisteredElement } from './render-registered-element.js';
import { resolveFormEngine } from '../../contexts/resolve-form-engine.js';
import { peekOwningParticipation } from '../../contexts/form-engine-owner.js';
import { constraintsFromParticipation, standaloneConstraints } from '../../lib/participation-snapshot.js';
import type { ConstraintEvaluationContext } from './render-registered-element.js';
import { ConstraintElement } from './constraint-element.js';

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

	const constraints = 'constraints' in config ? config.constraints : undefined;
	const constraintValues = values ?? constraintContext?.values ?? initialValues ?? {};
	const fieldConstraintContext: ConstraintEvaluationContext = {
		values: constraintValues,
		initialValues: initialValues ?? constraintContext?.initialValues,
		rowIds: constraintContext?.rowIds,
		participation: constraintContext?.participation,
		fieldPath: name ?? constraintContext?.fieldPath,
		scopePath: scopePath ?? constraintContext?.scopePath,
	};
	if (!constraints?.length) {
		return renderRegisteredElement(
			config,
			resolvedEngine,
			{
				name,
				id,
				instanceId,
			},
			fieldConstraintContext,
		);
	}

	const baseRequired = isFieldRequired('rules' in config ? config.rules : undefined);
	const fieldPath = composeParticipationPath(config, name, fieldConstraintContext.fieldPath ?? scopePath);
	const participation = constraintContext?.participation ?? peekOwningParticipation();
	const snapshot = participation
		? constraintsFromParticipation(participation, fieldPath, baseRequired)
		: standaloneConstraints(config, fieldPath, constraintValues, baseRequired);
	const { shouldShow } = snapshot;
	const item = gridElement(resolvedEngine.getLayout(), 'item', {
		grid: 'grid' in config ? config.grid : undefined,
		placementOnly: true,
	});

	return (
		<ConstraintElement
			classes={['se-form-field', item.className, 'se-form-constraint', className]}
			data-se-constraint-field={fieldPath}
			data-se-theme={item.attributes['data-se-theme']}
			style={{ ...item.style, ...style }}
			hidden={!shouldShow}
		>
			{renderRegisteredElement(
				config,
				resolvedEngine,
				{
					name,
					id,
					instanceId,
				},
				fieldConstraintContext,
				snapshot,
			)}
		</ConstraintElement>
	);
}
