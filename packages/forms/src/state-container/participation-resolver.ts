import {
	hasParticipationRules,
	resolveParticipation,
	type ValidationStep,
	type Participation,
} from '../engine/value-validation.js';
import { toPlain, type NullMap } from './value-tree.js';

const NONE: Participation = Object.freeze({
	excluded: Object.freeze([]),
	skippedSteps: Object.freeze([]),
	fields: Object.freeze({}),
});

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
	a.length === b.length && a.every((value, index) => value === b[index]);

/**
 * What the constraints of `steps` say about `values`, keeping the parts of `previous` that are equal so a snapshot's
 * reference holds while nothing changed.
 */
export function createParticipationResolver(
	steps: readonly ValidationStep[],
): (values: NullMap, previous?: Participation) => Participation {
	const participates = hasParticipationRules(steps);
	return (values, previous = NONE) => {
		if (!participates) return NONE;
		const next = resolveParticipation(steps, toPlain(values) as Record<string, unknown>);
		const excluded = sameList(next.excluded, previous.excluded) ? previous.excluded : Object.freeze(next.excluded);
		const skippedSteps = sameList(next.skippedSteps, previous.skippedSteps)
			? previous.skippedSteps
			: Object.freeze(next.skippedSteps);
		const names = Object.keys(next.fields);
		const same =
			names.length === Object.keys(previous.fields).length &&
			names.every((name) => {
				const before = Object.hasOwn(previous.fields, name) ? previous.fields[name] : undefined;
				const now = next.fields[name];
				return (
					before?.hidden === now.hidden &&
					before.disabled === now.disabled &&
					before.required === now.required
				);
			});
		const fields = same
			? previous.fields
			: Object.freeze(
					Object.fromEntries(Object.entries(next.fields).map(([name, one]) => [name, Object.freeze(one)])),
				);
		return excluded === previous.excluded && skippedSteps === previous.skippedSteps && fields === previous.fields
			? previous
			: Object.freeze({ excluded, skippedSteps, fields });
	};
}
