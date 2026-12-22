import { type BaseValidationRule, isFieldRequired } from '@schema-engine/forms';
import type { ContainerState } from '../contexts/form-engine-owner.js';

/**
 * Whether the render overlay marks an element required.
 *
 * @remarks
 * `renderRegisteredElement` overlays `required` on the config it renders: the
 * element's own required rule, a matching `require` constraint, or one passed
 * down by a fieldset. Element schemas do not declare it. Inputs show it as the
 * required marker only; it never enters the serialized rules, so constraint
 * sync, which owns the live `required` rule, can lift it again.
 */
export function isRenderedRequired(config: object): boolean {
	return 'required' in config && config.required === true;
}

/**
 * The `disabled` and `required` a container passes down to its child elements.
 *
 * @remarks
 * It is composed into the config each child renders with and never into the child's definition, which keeps what the
 * engine marked on it. `required` passes when the render overlay marks the container required and either the container
 * declares constraints or its own required rule is not the source; `se-field` then applies the live rule from the
 * constraint context.
 */
export function containerState(config: {
	disabled?: boolean;
	ownDisabled?: boolean;
	constraints?: readonly unknown[];
	rules?: ReadonlyArray<BaseValidationRule>;
}): ContainerState {
	return {
		disabled: config.disabled === true || config.ownDisabled === true,
		ownDisabled: config.ownDisabled === true,
		required: isRenderedRequired(config) && (Boolean(config.constraints?.length) || !isFieldRequired(config.rules)),
	};
}
