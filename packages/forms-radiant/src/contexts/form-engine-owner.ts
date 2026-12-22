import type { DerivedResult, Participation, FormEngineRuntime as FormEngine } from '@schema-engine/forms';

/** What a container passes down to the elements it renders as its children. */
export interface ContainerState {
	readonly disabled: boolean;
	/** Whether a renderer of the container disabled it whatever the form says. */
	readonly ownDisabled?: boolean;
	readonly required: boolean;
}

/** Where the form's config holds an element, and what the containers around it can do to it. */
export interface ElementPlace {
	/**
	 * The indices that lead to the element from the form: of its step, then of an element among its siblings at each
	 * depth. Absent for an element rendered outside the steps, or that is none of the children its container has.
	 */
	readonly at?: string;
	/** Whether a constraint of the element or of a container around it can disable or require it. */
	readonly stateful: boolean;
}

/** The place of the container whose children are being rendered, with those children as the config holds them. */
export interface ChildrenPlace extends ElementPlace {
	readonly elements: readonly object[];
}

/** What an element that renders reads from the render around it. */
export interface RenderScope {
	/** The engine that owns the element, which a field host and a container's children resolve. */
	readonly engine?: FormEngine;
	/** The values standalone constraints are evaluated against. */
	readonly values?: Record<string, unknown>;
	/** The form's start values, so a field in a group or a nested array renders what the client's container starts from. */
	readonly initialValues?: Record<string, unknown>;
	/** The container's row ids by array path, so a nested array renders the rows the client's container will hold. */
	readonly rowIds?: Readonly<Record<string, readonly string[]>>;
	/** What the form says shows, is disabled and is required, so a nested field prints what the client will say. */
	readonly participation?: Pick<Participation, 'fields'>;
	readonly place?: ChildrenPlace;
	/**
	 * The text of each field's server error, by field path, for a server render of a refused submission.
	 *
	 * @remarks Set by `FormInstance` on the server only; a client render leaves it unset, as its container paints the errors.
	 */
	readonly fieldErrors?: Readonly<Record<string, string>>;
	/**
	 * The held result of a derivation by id, for a server render to print the elements bound to it with.
	 *
	 * @remarks Set by `FormInstance` on the server only, from a runtime that is never mounted, so a synchronous derivation answers and an asynchronous one is `idle` with reason `unmounted`, as the React renderer's first render reads it. A client render leaves it unset: the host of a bound element reads its runtime.
	 */
	readonly derived?: (id: string) => DerivedResult | undefined;
	/** The server error of the element being rendered, which its field host prints. Never inherited. */
	readonly fieldError?: string;
	/** What the container around passes to its children. Never inherited. */
	readonly containerState?: ContainerState;
}

let owningScope: RenderScope = {};

/** The scope of the render in progress, empty outside one. */
export function peekRenderScope(): RenderScope {
	return owningScope;
}

/**
 * Renders inside `scope`, on top of the scope around it: what `scope` leaves out or `undefined` is inherited.
 *
 * @remarks
 * `fieldError` and `containerState` are the exception. They are for the render they are given to and no further: a
 * field in a group never shows the group's error, and a child that is a container decides itself what it passes on.
 *
 * Correct only while element rendering is synchronous: the scope is restored when this returns, so an element that
 * awaited mid-render would read whichever is current by then. A host that renders later, as `se-form-array` and
 * `se-live-element` do, keeps what it needs and opens a scope of its own.
 */
export function renderInScope<T>(scope: RenderScope, render: () => T): T {
	const previous = owningScope;
	const given = Object.entries(scope).filter(([, value]) => value !== undefined);
	owningScope = { ...previous, fieldError: undefined, containerState: undefined, ...Object.fromEntries(given) };
	try {
		return render();
	} finally {
		owningScope = previous;
	}
}
