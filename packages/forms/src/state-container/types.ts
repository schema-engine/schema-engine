import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { FieldParticipation, ValidationStep } from '../engine/value-validation.js';
import type { ValidationRegistry } from '../schemas/validation/validation-registry.js';
import type { FieldArrayCommands } from './field-array.js';

/**
 * The internal form state contract: what a form's state container owns, and what it leaves to others.
 *
 * @remarks
 * The container owns the nested value tree, field state (errors, touched, dirty), field-array row ids and
 * the atomic updates that keep them consistent. A path is a plain dotted path with the row index in it
 * (`contacts.1.email`) wherever the API takes one, and {@link FORM_ROOT} names the form itself. It holds
 * no submission state (`status`, `failures`, `submitCount`, the lock): the runtime owns those. Moving focus,
 * native controls and native submit belong to the host, and there is no control registration: a host
 * bridges a control into the container with {@link FormStateContainer.setValue},
 * {@link FormStateContainer.focus} and {@link FormStateContainer.blur} (the container keeps which field is in
 * focus and publishes its visits through {@link FormStateContainer.subscribeFieldEvents}), reports the control's native validity with
 * {@link FormStateContainer.reportNative}, and submits with {@link FormStateContainer.submit}, whose result
 * carries the way to hand back the server's answer.
 *
 * The container is named for what it holds, not `FormStore`, which is a class of Radiant UI. The contract is
 * public through `@schema-engine/forms/state-container`, with `@schema-engine/forms/csrf` and
 * `@schema-engine/forms/server-errors` beside it. Its conformance suite is `formStateContainerConformance` from
 * `@schema-engine/forms/testing`, which takes the `describe` and `test` of any test runner.
 */

/**
 * The key of an error about the form itself rather than a field, in `snapshot.errors` and in `setServerErrors`.
 *
 * @remarks Path segments that start with `__` are reserved, so no field can have this name.
 */
export const FORM_ROOT = '__root__';

/**
 * When a field validates before a check of it has failed: on `change`, on `blur`, on both (`all`), on the
 * first `blur` and on every change after it (`onTouched`, as React Hook Form's mode of that name) or only on
 * an explicit {@link FormStateContainer.validate}.
 */
export type FormValidationMode = 'onSubmit' | 'onChange' | 'onBlur' | 'onTouched' | 'all';

/** When a field validates once a {@link FormStateContainer.validate} over it has failed. */
export type FormReValidateMode = 'onSubmit' | 'onChange' | 'onBlur';

/** Who reported an issue. */
export type FormStateSource = 'server' | 'validation' | 'native';

/**
 * One thing wrong with a path, who said so, and what a translation needs to say it.
 *
 * @remarks
 * `type` names the problem for a program: the rule's type (`'minLength'`), the `ValidityState` flag of a
 * native control (`'typeMismatch'`) or the server's code. `ruleId` is the author's stable name for the
 * rule, so two `pattern` rules stay distinguishable. `params` are the numbers and names the text is
 * built from, serializable (`{ minLength: 8 }` for a rule, `{ minLength: 8 }` for a native control).
 * `message` is only the text the author wrote on the rule, or the server or control sent, for a host with no
 * translation of the issue, and may be absent. Text the schema library would make up is never used.
 */
export interface FormStateIssue {
	readonly type: string;
	readonly source: FormStateSource;
	readonly ruleId?: string;
	readonly params?: Readonly<Record<string, unknown>>;
	readonly message?: string;
}

/**
 * The error of a path: the issue to show, and every issue the path has.
 *
 * @remarks
 * The fields of the issue are those of `all[0]`, so the error reads like a single issue, and `all` is
 * never empty. `all` lists, in this order, what the server said, then each rule the value fails in
 * authored order (never the order the checks finished in), then what a host holds for a control it cannot read yet
 * (`reportNative` with `{ held: true }`), then what the platform's own control reports. The held and the control's
 * facts both have the source `'native'`.
 * The same error object comes back while none of that changes.
 */
export interface FormStateError extends FormStateIssue {
	readonly all: readonly FormStateIssue[];
}

/**
 * Advice about a path: shaped and timed exactly like an error, and never blocking.
 *
 * @remarks
 * It comes from rules declared with `severity: 'warning'`, so its issues have the source `'validation'`.
 * It never affects `isValid`, `validate` or `checkValidity`. A server cannot send warnings yet.
 */
export type FormStateWarning = FormStateError;

/**
 * Why a submission as a whole failed, in the shape of an issue, so a host words it with the one formatter.
 *
 * @remarks
 * It is not a {@link FormStateIssue}: a submission failure (the action that threw, the callback that
 * rejected, the service that was down) concerns no field and the snapshot never holds one. `type` names the
 * failure for a program, `params` fill the text, and `message` is only the text the failure itself carried.
 */
export interface FormSubmissionIssue {
	readonly type: string;
	readonly source: 'submission';
	readonly params?: Readonly<Record<string, unknown>>;
	readonly message?: string;
}

/**
 * Turns an issue into the text to show, for the field at `field.path`.
 *
 * @remarks
 * The one seam between the engine, which reports what is wrong (`type`, `ruleId`, `params`), and the text
 * of the application's language, which the engine does not own. A binding takes one from its host and
 * calls it for the issue to show (an error or warning is itself an issue) and for each of `all` it lists,
 * falling back to `issue.message` when the host gives none or the formatter returns nothing worth showing.
 * `ruleId` picks a text of one rule, `type` a text of a kind of rule, and `params` fill its numbers. The
 * action context and the bindings use this same issue type, so one formatter serves them all. A
 * {@link FormSubmissionIssue} goes through it too, with the path of the form ({@link FORM_ROOT}).
 */
export type FormIssueFormatter = (
	issue: FormStateIssue | FormSubmissionIssue,
	field: { readonly path: string },
) => string;

/**
 * An issue as a caller of `setServerErrors` may give it.
 *
 * @remarks
 * Every part is optional, as a server response may carry only a code or only a message. A missing `type`
 * is kept as `'server'`. An issue with nothing but a type still counts as an error: it blocks
 * {@link FormStateContainer.validate}.
 */
export interface FormStateErrorInput {
	readonly type?: string;
	readonly params?: Readonly<Record<string, unknown>>;
	readonly message?: string;
}

/** What `setServerErrors` takes: one issue or a list of them for each path. */
export type FormStateErrorsInput = Readonly<Record<string, FormStateErrorInput | readonly FormStateErrorInput[]>>;

/**
 * What a platform control reports about its value.
 *
 * @remarks
 * `type` is the `ValidityState` flag (`'valueMissing'`, `'typeMismatch'`, `'tooShort'`), `params` the
 * constraint behind it that a text needs (`{ minLength: 8 }`, `{ pattern: '[0-9]+' }`), `message` the
 * control's own text, a fallback only.
 */
export interface NativeValidity {
	readonly type: string;
	readonly params?: Readonly<Record<string, unknown>>;
	readonly message?: string;
}

/**
 * Options of {@link FormStateContainer.reportNative}.
 */
export interface ReportNativeOptions {
	/**
	 * Reports the facts as held by the host, not by the control: a host that cannot read a control yet, because the code of
	 * its widget is still loading, holds a fact for its path and withdraws it itself.
	 *
	 * @remarks
	 * A held fact counts in validation as a control's fact does, and is shown before it, but it is kept apart: the
	 * control channel, which reports `null` for each control it finds valid, never withdraws it, and a fact the control
	 * channel reports never replaces it. It is bound to the value held and moves with its row as a control's fact
	 * does, and a reset clears it.
	 */
	readonly held?: boolean;
}

/**
 * How a check of the form ended, and what the host may do next.
 *
 * @remarks
 * `'passed'`: the scope was current and no error from any source remains at the paths that take part.
 * `'invalid'`: the scope was current and an error blocks. `'overtaken'`: an edit, a row move or a reset outran the
 * check, and the retry over the same rows was outrun too or the rows are gone, so there is no verdict and nothing
 * stale was written: ask again, and do not show errors the user did not cause. A {@link FormSubmitResult} is built on
 * it, so the outcomes are listed here only.
 */
export type FormValidateResult =
	{ readonly outcome: 'passed' } | { readonly outcome: 'invalid' } | { readonly outcome: 'overtaken' };

/**
 * How a submission ended, and what the host may do next.
 *
 * @remarks
 * `'passed'`: the scope was current and nothing blocks; `values` are exactly the values that passed, frozen,
 * nested like `snapshot.values`, without the paths that took no part and the keys no field that holds a value
 * declares (a static element's name too), and with the config's `payload`. They are plain objects with
 * `Object.prototype`, like `snapshot.values`: test a key with `Object.hasOwn`, since `in` also finds
 * `Object.prototype`'s members. An edit during the check followed by a retry that passes leaves the edit in them. `setServerErrors` hands back
 * the server's answer to that submission. `'invalid'`: the scope was current and an error blocks, or a strict
 * submission refused a key (`refused`), so show the
 * errors and focus. `'overtaken'`: an edit, a row move, a reset, a later submission or a superseded check outran
 * it, so there is no verdict on anything: ask again, and do not show errors the user did not cause.
 */
export type FormSubmitResult =
	| { readonly outcome: 'overtaken' }
	| {
			readonly outcome: 'invalid';
			/**
			 * Each key a strict submission refused: those with a reserved segment first, then the others in the order of the
			 * values, and none below another; present only for `submit({ strict: true })`.
			 *
			 * @remarks Empty when only the fields' own errors block: those are in `snapshot.errors`, as for any submission.
			 */
			readonly refused?: readonly FormValueRefusal[];
	  }
	| {
			readonly outcome: 'passed';
			readonly values: Readonly<Record<string, unknown>>;
			/**
			 * Shows the server's answer to this submission, replacing the answer shown so far.
			 *
			 * @remarks
			 * Each path takes one issue or a list, and {@link FORM_ROOT} stands for the form. Throws for a path with
			 * a reserved `__` segment other than `FORM_ROOT`, and for a path that names a row the submitted values
			 * did not have, with a `FormPathError`. Paths are as they are in `values`: an index counts only the rows that took part, and the container maps it to the form's row (so with the middle one of three rows left out, `rows.1` is the third row). An error for `contacts.0.email` lands
			 * on that row wherever it is now, and is dropped when the row is gone. A path no field declares cannot be
			 * shown at a field, so its issues move to `FORM_ROOT`, keeping their type, params and message. An error is applied only when its
			 * target, and every value its rules read, are unchanged since the submission, and only while this is the
			 * latest submission and no reset came between: otherwise the call does nothing. An error is cleared
			 * when its path, or a path its rules read, is edited.
			 */
			readonly setServerErrors: (errors: FormStateErrorsInput) => void;
	  };

/**
 * Why the container did not take a key of a whole tree of values, or a strict submission refused it.
 *
 * @remarks
 * `'reserved-segment'`: a segment of the key is reserved, so it was never written. The others are refused by
 * `submit({ strict: true })`: `'payload'`, a top-level key the config's `payload` replaces; `'undeclared'`, a key no
 * field that holds a value declares (a static element's name too); `'excluded'`, a value at a path that takes no part
 * (a hidden or disabled field, a field of a skipped step, and what is inside them).
 */
export type FormValueRefusalReason = 'reserved-segment' | 'payload' | 'undeclared' | 'excluded';

/**
 * A key of a whole tree of values that the container did not take, and why.
 *
 * @remarks `path` is the dotted path of the key in that tree, with the row index in it (`contacts.0.__x`).
 */
export interface FormValueRefusal {
	readonly path: string;
	readonly reason: FormValueRefusalReason;
}

/** How {@link FormStateContainer.submit} reads what it submits. */
export interface FormSubmitOptions {
	/**
	 * Refuse what the submitted values would not carry as given, instead of dropping it.
	 *
	 * @remarks
	 * The submission is `'invalid'` with one {@link FormValueRefusal} for each key a passed submission would leave out
	 * or replace: a key no field declares, a value at a path that takes no part, a top-level key the `payload`
	 * replaces, and, with `values`, a key with a reserved segment. The fields are validated all the same, so their
	 * errors are in the snapshot. It compares the values the container holds, defaults included, so a server that
	 * checks a posted body passes it as `values`. It does not check that a value is the kind its field declares: that
	 * is the submission schema's (`engine.submissionSchema(config)`), which a runtime applies after the container.
	 */
	readonly strict?: boolean;
	/**
	 * A whole tree to submit: it replaces every value, as {@link FormStateContainer.setValues} does, in the same update.
	 *
	 * @remarks
	 * Written without the validation a change starts, since the submission validates the form. An edit while the
	 * submission is validated makes it `'overtaken'` rather than retried, so its verdict is about these values. The
	 * submission rejects with a `TypeError`, before anything is written, when it is not a plain record.
	 */
	readonly values?: Readonly<Record<string, unknown>>;
}

/** Who moved focus into a field: the `'user'`, or the `'program'` when the form moved it itself (to the first error, `setFocus`, a row that was just added). */
export type FormFieldSource = 'user' | 'program';

/**
 * What happened to a field the user visited, as {@link FormStateContainer.subscribeFieldEvents} publishes it.
 *
 * @remarks
 * A visit is the time focus is in a field, from `focus` to `blur`. `commit` is published when the visit ends
 * with a value that differs from the one it began with: `previous` is that value and `value` the one now, both
 * plain. It carries the `source` of the focus that began the visit. A visit ends by `blur` or by a `focus` of another path, and in both the
 * path is touched and its validation started before the commit is published. A visit that ends where it began commits
 * nothing, and there is no event for a blur alone.
 */
export type FormFieldEvent =
	| { readonly type: 'focus'; readonly path: string; readonly source: FormFieldSource }
	| {
			readonly type: 'commit';
			readonly path: string;
			readonly value: unknown;
			readonly previous: unknown;
			readonly source: FormFieldSource;
	  };

/**
 * The immutable state a subscriber reads.
 *
 * @remarks
 * Stable: {@link FormStateContainer.getSnapshot} returns the same object until something changes, and a
 * branch that did not change keeps its reference, in `values` and in every map. Maps are plain records,
 * frozen, keyed by dotted path. An opaque value, such as an array holding `File` objects, is kept and
 * compared by reference: it is never copied, frozen or diffed.
 *
 * Paths that take no part in validation (hidden or disabled fields, and what is inside them) are absent
 * from `errors`, `warnings` and `validating`.
 */
export interface FormStateSnapshot {
	/** The nested value tree. */
	readonly values: Readonly<Record<string, unknown>>;
	/**
	 * The error of each path, with every issue it has in `all`.
	 *
	 * @remarks
	 * Never inherited: an error on `contacts` is not an error on `contacts.0.email`, and both can be present.
	 * An error about the form itself is at {@link FORM_ROOT}.
	 */
	readonly errors: Readonly<Record<string, FormStateError>>;
	/** The advice of each path, shaped like `errors` and never blocking. */
	readonly warnings: Readonly<Record<string, FormStateWarning>>;
	/** The paths the user has blurred; a mark on a container covers the fields below it. Moves with its row. */
	readonly touched: Readonly<Record<string, true>>;
	/**
	 * The paths whose value differs from the defaults.
	 *
	 * @remarks An array's own mark means its row count changed; its rows are compared by index, so appending a row does not make the existing rows dirty.
	 */
	readonly dirty: Readonly<Record<string, true>>;
	/** The ids of an array's rows, by array path, in row order. */
	readonly rowIds: Readonly<Record<string, readonly string[]>>;
	/**
	 * The paths a check the container started is still running for.
	 *
	 * @remarks
	 * A path is listed while the latest check that asked for it is running: a check overtaken by a later one
	 * for the same path does not keep it pending. Pending is state, never an issue. It moves with its row.
	 */
	readonly validating: Readonly<Record<string, true>>;
	/** Whether no error from any source is recorded for a path that takes part. Cheap, and not a fresh check. */
	readonly isValid: boolean;
	/**
	 * How many times the form was reset: it goes up by one on every {@link FormStateContainer.reset} and on nothing else.
	 *
	 * @remarks
	 * It lets what lives around the container, such as a runtime's submission and step state, notice a reset
	 * that no one told it about, since `reset` is the only way back and any caller may use it.
	 */
	readonly generation: number;
	/**
	 * The paths of the fields with a `defaultValue` bound to a derivation that a write from outside the form has taken
	 * over, whose values their derivations leave as they are; absent while there is none.
	 */
	readonly owned?: readonly string[];
	/**
	 * What the form's constraints say, resolved in order against the values with whatever took no part absent.
	 *
	 * @remarks
	 * `skippedSteps` lists the ids of the steps its constraints hide. `fields` has an entry for each rendered path that has a constraint,
	 * is disabled by authoring or is held by a skipped step; `selectFieldState` folds the ancestors in. The same object comes back
	 * while nothing in it changes, however much else does.
	 */
	readonly participation: {
		readonly skippedSteps: readonly string[];
		readonly fields: Readonly<Record<string, FieldParticipation>>;
	};
}

/**
 * The commands over a form's state, and the stable reads a binding builds on.
 *
 * @remarks
 * Every command is one atomic update: subscribers are notified once, and never see an array's values
 * and its row state out of step. No member depends on how it is called, so a binding may pass any of
 * them as a callback. Read state with `getSnapshot` and the selectors of `selectors.ts`.
 */
export interface FormStateContainer {
	/** Registers a listener for every snapshot change; returns the function that removes it. */
	subscribe(listener: () => void): () => void;
	getSnapshot(): FormStateSnapshot;
	/** The snapshot to render on the server and during hydration: the initial state, never replaced. */
	getServerSnapshot(): FormStateSnapshot;

	/** The value at a dotted path, from the current state. */
	getValue(path: string): unknown;
	/**
	 * Replaces the whole branch at `path`.
	 *
	 * @remarks
	 * Throws a `FormPathError` for a path with a reserved segment (one that starts with `__`, or `constructor`, `prototype`, `__proto__`) and for a path that names a row its array does not
	 * have: rows are made with `fieldArray`, so a write cannot leave holes or rows without an id. It is a change: it validates when the mode says so, re-validates dependents, and drops what describes
	 * a value that is gone: the errors a server answered with at the path and below, and on the paths around it, the form included,
	 * and the native facts of the value. The state of rows and objects the branch no longer holds is dropped with
	 * them. A write that leaves the value as it is changes nothing.
	 */
	setValue(path: string, value: unknown): void;
	/**
	 * Replaces every value with `values`, as `setValue` replaces one branch, and returns the keys it did not take.
	 *
	 * @remarks
	 * For values that come whole, such as the body a browser posted: the rows its arrays hold are made, with ids, and
	 * what it leaves out is gone, the defaults included. A key with a reserved segment, at any depth and inside a field's
	 * own value too, is dropped and returned as a {@link FormValueRefusal}, never thrown, so a server can answer it as a
	 * validation result. It is one change, as `setValue` is: a field the mode validates on a change, such as one a
	 * failed check marked under `reValidateMode: 'onChange'`, is validated as a `setValue` there would validate it. Throws a `TypeError` when `values` is not a plain record.
	 */
	setValues(values: Readonly<Record<string, unknown>>): readonly FormValueRefusal[];
	/**
	 * Writes several paths as one change.
	 *
	 * @remarks
	 * Each entry writes as `setValue` does, in order, except that an array at the path of a list gives it new rows, as
	 * `fieldArray(path).replace` does, and a later entry may name a row an earlier one made. Subscribers hear of one change.
	 * It throws the `FormPathError` of `setValue`, and writes nothing, when an entry names a path `setValue` refuses.
	 *
	 * `owned` says whose a field with a bound default is once the change is in (see the snapshot's `owned`): `true`, the
	 * user's; `false`, the form's, so it takes what its derivation answers again, at once. Left out, the write decides it,
	 * as `setValue` does. It means nothing for any other path, so with what a path held before and the `owned` mark it had,
	 * a later write puts both back.
	 *
	 * The containers of `createFormStateContainer` have it. It is optional so that a container written against an earlier
	 * release still conforms.
	 */
	write?(entries: readonly { readonly path: string; readonly value: unknown; readonly owned?: boolean }[]): void;
	/**
	 * Says the user is in the field at `path`, so a later `blur` can tell whether the visit changed its value.
	 *
	 * @remarks
	 * The path is checked as in `setValue`. It publishes a `focus` event and keeps the value the field holds
	 * now. A host reports one `focus` per visit: a second one for the path in focus is the same visit and
	 * publishes nothing, and one for another path ends the visit before it first, exactly as `blur` of that
	 * path does: it marks it touched, starts its validation as the mode says, and then publishes the commit when
	 * the value changed. A `focus` of the path that is not in focus changes no state otherwise. `source` is
	 * `'program'` when the host moved focus itself.
	 *
	 * Called from a listener (of the snapshot or of the field events), `focus` and `blur` run after the delivery
	 * that is in progress, not inside it, so a listener always hears a state that is final.
	 */
	focus(path: string, options: { readonly source: FormFieldSource }): void;
	/**
	 * Marks `path` touched, and validates it when the mode says so.
	 *
	 * @remarks
	 * The path is checked as in `setValue`. A control whose value the host has not written yet is written with
	 * `setValue` first: the two are separate commands, and the end state is the one a single command would
	 * leave. When `path` is the field in focus it ends the visit, and publishes a `commit` if the value now is not
	 * the one the visit began with (compared as `dirty` compares, so a list that is put back is no change). A
	 * `blur` of any other path is never a commit. A `focus` of another path ends the visit the same way, so a
	 * commit always follows the touch and the start of the validation of the field it commits.
	 */
	blur(path: string): void;
	/**
	 * The path of the visit that is open, or none when the user is in no field the container knows of.
	 *
	 * @remarks
	 * It is where the visit is now: a row operation moves it with its row, and a reset, a row operation or a write
	 * that leaves no row for it ends it, so a host that mirrors the visit asks the container instead of keeping the
	 * path it reported. A `focus` a listener issued is open once the delivery it came from is over.
	 */
	getFocusedPath(): string | undefined;
	/**
	 * Registers a listener for the visits to fields; returns the function that removes it.
	 *
	 * @remarks
	 * It hears the `focus` and `commit` of {@link FormFieldEvent}, for a host that must react to a field being
	 * entered or committed without comparing snapshots. Only `focus` and `blur` make events: a value written
	 * with no visit around it, a reset, a row operation, a `sync` or hydration is never a focus or a commit.
	 * A reset or row operation during a visit starts the visit over from the value it left; a row operation on the
	 * array that holds the visit's path moves the visit with its row, and a reset, row operation or write that
	 * leaves no row for it ends it, with no commit. A write with
	 * `setValue` inside a visit is the visit's, whoever made it. A `commit` is published after `blur` has marked
	 * the path touched and started its validation, so a listener reads the state the blur left. It is not part of
	 * the snapshot, and `subscribe` hears nothing of it.
	 */
	subscribeFieldEvents(listener: (event: FormFieldEvent) => void): () => void;
	/**
	 * Reports what the platform's controls say about the values the container holds, with no input from the user.
	 *
	 * @remarks
	 * The one channel for native validity, for a host that owns controls: a path with its fact, `null` for a
	 * control that reports itself valid or goes away, which withdraws the fact. A host reports a fact on a
	 * change, a blur, a reset, or when a control's constraints change, and withdraws it when its control
	 * disconnects. A fact is bound to the value held now and is dropped when that value changes, and it moves with
	 * its row. A fact that is already held is a no-op. Reporting is no change: nothing becomes dirty or touched,
	 * and one call is one commit that re-validates, in a single run, only the changed paths that were validated
	 * before, are in a failed scope, or have a check in flight, never to start validating a pristine one. A path no field
	 * of the config expands to for the values held (a name no field has, a removed row, anything below a scalar) is
	 * ignored. A reserved path throws a `FormPathError`, for the whole
	 * call and before anything is written. A fact is not part of the snapshot, so reporting alone notifies nobody.
	 *
	 * A host that cannot read a control yet reports its own facts with `{ held: true }` ({@link ReportNativeOptions}), so the
	 * controls' reports, which withdraw the fact of every control they find valid, never erase them.
	 */
	reportNative(facts: Readonly<Record<string, NativeValidity | null>>, options?: ReportNativeOptions): void;
	/**
	 * Replaces the defaults with `values` when given, then restores the values to the defaults and clears
	 * every error, native fact, touched and dirty mark and the failed-check state.
	 *
	 * @remarks Validation still running when this is called is dropped and not run again, and so are the submissions begun before it; every row gets a new id.
	 */
	reset(values?: Record<string, unknown>): void;
	/**
	 * Validates `paths` (the whole form when omitted, nothing when empty), records the findings and says how that ended.
	 *
	 * @remarks
	 * Every check records the scope it covered: the values it read, the values its rules depend on, the
	 * native facts, the reset generation and the rows by id. It is `'passed'` only when no error from any
	 * source remains at the paths that take part and that scope was still current when it finished. A check
	 * overtaken by an edit, a row move or a reset runs once more over the same rows, wherever they are now,
	 * and one that is overtaken again, or whose rows are gone, is `'overtaken'` without writing anything stale:
	 * it is not `'invalid'`, so the host must not read it as a failed field.
	 * It rejects with a `FormValidationFailure` naming the path and rule when a rule could not run. A failure
	 * of its own validation starts the failed-check state for those paths, so they re-validate by
	 * `reValidateMode` from then on. It does not mark anything submitted or touched.
	 */
	validate(paths?: readonly string[]): Promise<FormValidateResult>;
	/**
	 * Whether the form, or only `paths` and what is below them, is valid for the state at the moment of the call, by the same count as `validate`, without its writes.
	 *
	 * @remarks
	 * `paths` is read as in `validate`: omitted is the whole form, and empty is nothing, which is valid.
	 * It answers for the values, native facts, server errors and participation current when it was called,
	 * and for no later state: it is never retried and never mixes those with errors set afterwards, so the
	 * answer may already be out of date when it resolves. It writes no error and
	 * changes no state. Errors recorded earlier do not count, as the check validates afresh. It rejects with
	 * a `FormValidationFailure`, which keeps the `reason` and the `cause`, when a rule could not run.
	 */
	checkValidity(paths?: readonly string[]): Promise<boolean>;
	/**
	 * Submits the form: clears the server's answer to the last submission, validates the whole form and says how that ended.
	 *
	 * @remarks
	 * It validates as `validate()` does, with the same freshness and the one retry over the same rows (none when
	 * `options.values` is given: an edit makes it `'overtaken'`), and
	 * captures the submission the result speaks for: a later `submit` or a `reset` supersedes it, and the
	 * earlier one ends `'overtaken'` or has its `setServerErrors` ignored. Like `validate`, it rejects with a
	 * `FormValidationFailure` when a rule could not run, and a rejected call is no outcome.
	 */
	submit(options?: FormSubmitOptions): Promise<FormSubmitResult>;
	/**
	 * The commands of the array at `path`, the same object each time.
	 *
	 * @remarks
	 * Throws a `FormPathError` for a path with a reserved segment. Cached per path, and a path names a position: `contacts.0.phones` is whatever row is at index 0 now,
	 * not the row that was there when the commands were first asked for. Rows are read from
	 * `snapshot.rowIds[path]`; `toFieldArrayValue` combines the two for a widget.
	 */
	fieldArray(path: string): FieldArrayCommands;
}

/** What {@link createFormStateContainer} reads from a normalized form config. */
export interface FormStateContainerConfig {
	/**
	 * The steps whose elements make up the form: fields, rules and constraints.
	 *
	 * @remarks A step's own `constraints` decide whether it is skipped; a skipped step's fields take no part, as hidden fields do not.
	 */
	readonly steps: readonly ValidationStep[];
	/** When a field validates before a check of it has failed; the config schema always fills it. */
	readonly validationMode: FormValidationMode;
	/** When a field validates once a check of it has run; the config schema always fills it. */
	readonly reValidateMode: FormReValidateMode;
	/**
	 * Data that travels with every submission.
	 *
	 * @remarks It is merged into the `values` of a passed submission and is never a value of the form: not in the snapshot, not dirty, not validated. Its keys cannot name fields, which the config validation checks.
	 */
	readonly payload?: Readonly<Record<string, unknown>>;
}

/**
 * The part of a snapshot that a server hands to a client so the client starts from the same state.
 *
 * @remarks
 * The `values` and `rowIds` of a snapshot are plain, frozen and serializable (but for opaque values such as
 * files), so `JSON.stringify(toHydration(container.getServerSnapshot()))` is the payload, and a snapshot is itself
 * accepted. The rest of a snapshot is derived from what the server's container did, not state to restore.
 */
export interface FormStateHydration {
	readonly values: Readonly<Record<string, unknown>>;
	readonly rowIds: Readonly<Record<string, readonly string[]>>;
	/** The `owned` of the snapshot, so a field that is the user's stays theirs though its value is its default. */
	readonly owned?: readonly string[];
}

/**
 * What a container asks of the runtime that owns the derivations elements bind props to, to check a field of such an element.
 *
 * @remarks
 * A choice element whose `options` are bound to a derivation is checked against the list the derivation answered, and
 * never against one that is still arriving, so a check waits for the answer or the failure. A key is the list the result
 * holds, the last good one while it failed, and an empty list while there is none. The same schema comes back while no
 * result the element reads has changed: a check that finds another one when it ends was judged by a replaced list, and
 * is overtaken.
 */
export interface BoundValueSchemas {
	/**
	 * The value schema of the field at `fieldPath`, an instance of `element`, with the keys it binds resolved as they are now.
	 *
	 * @returns `'pending'` while a derivation the field reads is on its way, or its list is unknown because the runtime is
	 * not mounted, and `undefined` for an element that binds none.
	 */
	now(element: object, fieldPath: string): StandardSchemaV1 | 'pending' | undefined;
	/**
	 * The same schema once no derivation the field reads is on its way, or `undefined` for an element that binds none.
	 *
	 * @remarks
	 * A promise that rejects with `ValidationSuperseded` gives the check up: when `signal` aborts, at once if it already
	 * has, on a reset or an unmount of the runtime, and in a runtime not mounted for a derivation that runs over time.
	 * Any other rejection is a value declaration that could not run.
	 */
	settled(element: object, fieldPath: string, signal?: AbortSignal): Promise<StandardSchemaV1 | undefined>;
}

/** What {@link FormStateContainerFactory} builds a container from. */
export interface FormStateContainerOptions {
	/** The normalized form config: the elements, the validation timing and the payload all come from it, so no renderer can differ. */
	readonly config: FormStateContainerConfig;
	readonly registry: ValidationRegistry;
	readonly defaults?: Record<string, unknown>;
	/**
	 * The snapshot of a container that rendered the form elsewhere, to start from: its values and its row ids.
	 *
	 * @remarks
	 * Without it the container starts from `defaults` and mints deterministic row ids (walk order, one counter per
	 * container). With it the container starts from the values of the snapshot and adopts its row ids, so a client
	 * keeps the identity a server rendered, whatever rows the user had added there. Values and ids come from the same
	 * object, so there is nothing to compare; one whose ids do not match its own values cannot come from a real
	 * snapshot and throws. `defaults` still say what the form started from, and what
	 * `reset` restores, so pass the same ones the server used: the fields that differ from them are dirty.
	 */
	readonly snapshot?: FormStateHydration;
	/**
	 * The errors a server answered a submission of the values the container starts from with, in the shape
	 * `setServerErrors` takes (`fromProblemDetails` produces it): for a form rendered again after
	 * the server refused its post.
	 *
	 * @remarks
	 * They are the container's server errors from the start, in the snapshot and in `getServerSnapshot()`, as if
	 * `setServerErrors` had answered a submission of those values: an error clears when its field's value, or a value its
	 * rules read, changes, and the next `submit` or `reset` drops them all. A path no field declares is an error on the
	 * form, and a path that is not a field path throws, as `setServerErrors` does.
	 */
	readonly serverErrors?: FormStateErrorsInput;
	/**
	 * The derivations the form's elements bind props to, so a field whose options come from one is checked against the list it holds.
	 *
	 * @remarks Without it an element reads its bound keys as `undefined`, which is what the form's submission schema does.
	 */
	readonly bound?: BoundValueSchemas;
}

/** What `formStateContainerConformance` builds the container under test with. */
export type FormStateContainerFactory = (options: FormStateContainerOptions) => FormStateContainer;
