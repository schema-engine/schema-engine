import {
	type NormalizedElementConfig,
	foldFieldParticipation,
	resolveParticipation,
	type Participation,
} from '@schema-engine/forms';

/** What a server render decides for one field: whether it shows, is disabled and is required. */
export interface RenderedConstraints {
	shouldShow: boolean;
	shouldDisable: boolean;
	isRequired: boolean;
}

/**
 * Reads what the form's constraints say about a field from the participation the server's container holds.
 *
 * @remarks
 * The same source as the client: the container's participation of the values the server rendered, with the
 * containers around the field folded in, so the server markup hides what the client's container will hide, and
 * hydration changes nothing. A skipped step is not folded in: its `se-form-step` host hides it, and the renderer reads the fields
 * of that step from the participation of the step as if it were shown (`resolveParticipation`'s `shownStep`).
 */
export function constraintsFromParticipation(
	participation: Pick<Participation, 'fields'>,
	fieldPath: string,
	baseRequired: boolean,
): RenderedConstraints {
	const { hidden, disabled, required } = foldFieldParticipation(participation.fields, fieldPath);
	return { shouldShow: !hidden, shouldDisable: disabled, isRequired: required || baseRequired };
}

/**
 * What the form's constraints say about an element rendered on its own, outside a form render that holds the steps.
 *
 * @remarks
 * The same function as everywhere else: the element is resolved by `resolveParticipation` as a one-step config over the
 * values available, then folded at its path. Only the element's own constraints are known here, since no container
 * around it is.
 */
export function standaloneConstraints(
	config: NormalizedElementConfig,
	fieldPath: string,
	values: Record<string, unknown>,
	baseRequired: boolean,
): RenderedConstraints {
	const participation = resolveParticipation(
		[{ id: 'standalone', elements: [{ ...config, name: fieldPath }] }],
		values,
	);
	return constraintsFromParticipation(participation, fieldPath, baseRequired);
}

/**
 * Whether a static element's disabled or required state can change: it declares constraints, or its path or that of a
 * container around it has an entry in the participation.
 *
 * @remarks
 * The participation has an entry for every constrained path whatever its current result, so the server and the client
 * give the same answer. The path itself counts, since an element with no name and no id is keyed at the path of the
 * container around it. A container the config disabled has an entry too, which only costs a host that renders nothing.
 */
export function followsFormState(
	participation: Pick<Participation, 'fields'> | undefined,
	path: string,
	constrained: boolean,
): boolean {
	if (constrained) return true;
	const segments = path.split('.');
	return segments.some((_, depth) =>
		Object.hasOwn(participation?.fields ?? {}, segments.slice(0, depth + 1).join('.')),
	);
}
