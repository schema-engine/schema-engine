import { shouldSurfaceDependentError, type DependencyIndex } from '../schemas/validation/dependencies.js';
import { readAt, type State } from './container-state.js';
import { coveredAt, entries, hasMarkAround } from './state-tree.js';
import type { FormStateContainerOptions } from './types.js';
import type { NullMap } from './value-tree.js';

/** A path a change wrote, `exact` when it gave a list new rows: its own rules are checked and the rows are left alone. */
export interface ChangedPath {
	readonly path: string;
	readonly exact?: boolean;
}

/** Which events a change is, for the validation modes. */
interface ChangeEvents {
	readonly change: boolean;
	readonly blur: boolean;
}

/** What the triggers read of a form, and how they start a check. */
export interface TriggeredForm {
	readonly config: Pick<FormStateContainerOptions['config'], 'validationMode' | 'reValidateMode'>;
	readonly state: () => State;
	readonly dependencyIndex: () => DependencyIndex;
	/** Starts a recorded check of `names` that nobody awaits, `exact` for those paths alone. */
	readonly check: (names: readonly string[], exact?: boolean) => void;
}

/** Whether `path` has a check that a change of what it judged should run again: one decided, running or failed. */
export const wasChecked = (state: State, path: string): boolean =>
	hasMarkAround(state.validated, path) || hasMarkAround(state.validating, path) || coveredAt(state.failed, path);

/** Decides which paths a change validates. */
export function createValidationTriggers(form: TriggeredForm) {
	const { validationMode, reValidateMode } = form.config;
	const isFailed = (path: string): boolean => coveredAt(form.state().failed, path);
	const isTouched = (path: string): boolean => coveredAt(form.state().touched, path);

	function validatesOn(event: 'change' | 'blur', path: string): boolean {
		const target = event === 'change' ? 'onChange' : 'onBlur';
		if (isFailed(path)) return reValidateMode === target;
		if (validationMode === 'onTouched') return event === 'blur' || isTouched(path);
		return validationMode === 'all' || validationMode === target;
	}

	/** Names that must be validated after a change: the dependents of every watched path whose value moved. */
	function dependentsOfChange(previousValues: NullMap): string[] {
		const index = form.dependencyIndex();
		const changed = index.watched.filter(
			(path) => !Object.is(readAt(previousValues, path), readAt(form.state().values, path)),
		);
		return index
			.expand(changed)
			.filter((path) => shouldSurfaceDependentError({ touched: isTouched(path), submitted: isFailed(path) }));
	}

	/**
	 * The paths a change at `changedPath` validates by the mode.
	 *
	 * @remarks
	 * A change of the whole form, `''` from `setValues`, that the mode does not validate still validates each path a
	 * failed check or a blur marked when its own mode says so, as a `setValue` there would: only a marked path can
	 * answer differently from the form.
	 */
	function validatedByChange(changedPath: string, events: ChangeEvents): string[] {
		const validates = (path: string): boolean =>
			(events.change && validatesOn('change', path)) || (events.blur && validatesOn('blur', path));
		if (validates(changedPath)) return [changedPath];
		if (changedPath !== '') return [];
		const { failed, touched } = form.state();
		const marked = new Set([...entries(failed), ...entries(touched)].map(([path]) => path));
		return [...marked].filter(validates);
	}

	return {
		dependentsOfChange,
		/**
		 * Validates what a change calls for, without waiting for it.
		 *
		 * @remarks
		 * A changed path is validated with its descendants, or alone when `exact`: a row operation
		 * validates the array's own rules and leaves the rows, which the user has not reached, to their dependents.
		 */
		afterChange(
			previousValues: NullMap,
			changes: readonly ChangedPath[],
			events: ChangeEvents = { change: true, blur: false },
		): void {
			const names = new Set(dependentsOfChange(previousValues));
			const alone = new Set<string>();
			for (const { path, exact } of changes) {
				for (const self of validatedByChange(path, events)) (exact ? alone : names).add(self);
			}
			if (names.size > 0) form.check([...names]);
			if (alone.size > 0) form.check([...alone], true);
		},
	};
}
