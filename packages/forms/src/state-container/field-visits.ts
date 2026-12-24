import { tellListeners } from '../lib/tell-listeners.js';
import { readAt } from './container-state.js';
import { dirtyTree } from './dirty.js';
import { assertWritable, missingRow, movedPath } from './row-paths.js';
import type { RowOrder } from './state-changes.js';
import type { FormFieldEvent, FormFieldSource } from './types.js';
import { isWithin, toPlain, type NullMap } from './value-tree.js';

/** What the visits of a form need of its state. */
export interface VisitedForm {
	/** The values the form holds now. */
	readonly values: () => NullMap;
	/** Marks `path` touched and starts the validation the mode asks of a blur. */
	readonly touch: (path: string) => void;
	/** The visit the form starts in, which the form it replaces had open. */
	readonly open?: FieldVisit;
}

/** Which field the user is in, and the `focus` and `blur` commands that say so. */
export interface FieldVisits {
	readonly focus: (path: string, options: { readonly source: FormFieldSource }) => void;
	readonly blur: (path: string) => void;
	readonly focusedPath: () => string | undefined;
	/** The visit that is open, for a form that replaces this one. */
	readonly visit: () => FieldVisit | undefined;
	/** Puts the form in `visit`, or in none, with no event: the visit is the one of the form it replaces. */
	readonly resume: (visit: FieldVisit | undefined) => void;
	/** Registers a listener for what happens in a visit; returns the function that removes it. */
	readonly subscribe: (listener: (event: FormFieldEvent) => void) => () => void;
	/** Runs `work` as one delivery of notifications: a `focus` or `blur` issued during it runs once it is over. */
	readonly deliver: (work: () => void) => void;
	/** Starts the open visit over from the value now, when it is at or below `within`, or wherever it is. */
	readonly rebase: (within?: string) => void;
	/** Ends the visit, with no commit, and drops the commands, of a path whose row the form no longer has: the field is gone. */
	readonly dropMissingRows: () => void;
	/** Follows the open visit and the commands to where a row operation on `array` put their rows. */
	readonly followRows: (array: string, order: RowOrder) => void;
}

/**
 * The one visit the form is in: the path the user is in, who moved there, and the value it held on arrival.
 *
 * @remarks `at` is internal, so the comparison with the value now is the one `dirty` makes.
 */
interface Visit {
	path: string;
	readonly source: FormFieldSource;
	at: unknown;
}

/** A visit as one form hands it to the form that replaces it. */
export type FieldVisit = Readonly<Visit>;

/**
 * A `focus` or `blur` that has not finished: where its row is now, or none once the row is gone.
 *
 * @remarks A command is keyed by a row path, which means another row once a row operation has moved the rows, so it is followed exactly as the open visit is.
 */
interface Command {
	path: string | undefined;
	readonly run: (path: string, command: Command) => void;
}

export function createFieldVisits(form: VisitedForm): FieldVisits {
	const listeners = new Set<(event: FormFieldEvent) => void>();
	let visit: Visit | undefined = form.open && { ...form.open };
	/** How many notifications of subscribers or field events are being delivered, so a command a listener issues can wait for them. */
	let delivering = 0;
	const waiting: Command[] = [];
	const running: Command[] = [];

	function deliver(work: () => void): void {
		delivering += 1;
		try {
			work();
		} finally {
			delivering -= 1;
			if (delivering === 0) {
				while (waiting.length > 0) runCommand(waiting.shift());
			}
		}
	}

	/** Runs a command unless its row is gone, with the command listed as running so a row operation it provokes still moves it. */
	function runCommand(command: Command | undefined): void {
		if (!command || command.path === undefined || missingRow(command.path, form.values())) return;
		running.push(command);
		try {
			command.run(command.path, command);
		} finally {
			running.splice(running.indexOf(command), 1);
		}
	}

	/**
	 * Runs a `focus` or `blur` now, or after the notification that is being delivered when a listener issued it.
	 *
	 * @remarks
	 * A command finishes its whole state change, the visit included, before it notifies anyone, so what a
	 * listener sees is final. A listener that moves focus is a new command on that final state, run in order once
	 * the delivery is over, so a visit that was published is the open one until it ends the usual way. Until it
	 * runs it follows its row as the visit does, and it does nothing when the row is gone by then, so it never
	 * resolves by index alone.
	 */
	function whenIdle(path: string, run: Command['run']): void {
		const command: Command = { path, run };
		if (delivering === 0) return runCommand(command);
		waiting.push(command);
	}

	/** Applies `change` to the path of every command that has not finished. */
	function eachCommand(change: (path: string) => string | undefined): void {
		for (const command of [...waiting, ...running]) {
			if (command.path !== undefined) command.path = change(command.path);
		}
	}

	/** The commit that ending the visit says, when its value is not the one the visit began with. */
	function endVisit(): FormFieldEvent[] {
		if (!visit) return [];
		const { path, source, at } = visit;
		visit = undefined;
		const value = readAt(form.values(), path);
		if (dirtyTree(value, at) === undefined) return [];
		return [{ type: 'commit', path, value: toPlain(value), previous: toPlain(at), source }];
	}

	/** A write that is not the user's, such as a reset or a row operation, is no commit. */
	function rebase(within?: string): void {
		if (visit && (within === undefined || isWithin(visit.path, within)))
			visit.at = readAt(form.values(), visit.path);
	}

	/**
	 * Ends the visit if it is the path's, then touches `path`.
	 *
	 * @remarks The visit is over, and its commit is captured, before any subscriber is notified, so a subscriber that writes or resets on seeing the path touched cannot change what the visit committed.
	 *
	 * @returns The events of the end of the visit, to publish once the whole command is done.
	 */
	function leave(path: string): FormFieldEvent[] {
		const events = visit?.path === path ? endVisit() : [];
		form.touch(path);
		return events;
	}

	/** Delivers field events to the listeners, in order. */
	function publish(events: readonly FormFieldEvent[]): void {
		for (const event of events) {
			tellListeners(listeners, event, 'A field event listener of the form state container failed.');
		}
	}

	return {
		focus(path, { source }) {
			assertWritable('focus', path, form.values());
			whenIdle(path, (at, command) =>
				deliver(() => {
					if (visit?.path === at) return;
					const events = visit ? leave(visit.path) : [];
					const target = command.path;
					if (target === undefined || missingRow(target, form.values())) return publish(events);
					visit = { path: target, source, at: readAt(form.values(), target) };
					publish([...events, { type: 'focus', path: target, source }]);
				}),
			);
		},
		blur(path) {
			assertWritable('blur', path, form.values());
			whenIdle(path, (at) => deliver(() => publish(leave(at))));
		},
		focusedPath: () => visit?.path,
		visit: () => visit && { ...visit },
		resume(open) {
			visit = open && { ...open };
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		deliver,
		rebase,
		dropMissingRows() {
			if (visit && missingRow(visit.path, form.values())) visit = undefined;
			eachCommand((path) => (missingRow(path, form.values()) ? undefined : path));
		},
		/**
		 * Follows the open visit to where a row operation put its row, then starts it over from the value there.
		 *
		 * @remarks
		 * A visit in a row the operation removed is over, with no commit: the field it was in is gone. A visit of the
		 * array itself, or of a path the array is in, is started over, since the operation changed its value. An
		 * operation on any other array leaves the visit alone.
		 */
		followRows(array, order) {
			eachCommand((path) => movedPath(path, array, order));
			if (!visit) return;
			if (visit.path === array || array.startsWith(`${visit.path}.`)) return rebase();
			if (!visit.path.startsWith(`${array}.`)) return;
			const moved = movedPath(visit.path, array, order);
			if (moved === undefined) {
				visit = undefined;
				return;
			}
			visit.path = moved;
			rebase();
		},
	};
}
