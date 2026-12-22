import type { DerivedResult, Participation, FormEngineRuntime as FormEngine } from '@schema-engine/forms';

/**
 * Engine that owns the field currently being rendered.
 *
 * @remarks
 * {@link renderRegisteredElement} is the only writer. Field hosts read it so
 * initial SSR, standalone {@link FormElement} renders, and later array updates
 * share one ownership path: the engine passed into that render. Dynamic hosts
 * such as `se-form-array` retain the same engine on the element and pass it
 * back into {@link FormElements} on subsequent updates.
 *
 * Correct only while element rendering is synchronous: the value is restored
 * when {@link renderWithOwningFormEngine} returns, so an element that awaited
 * mid-render would read whichever engine happens to be current by then.
 */
let owningEngine: FormEngine | undefined;

export function renderWithOwningFormEngine<T>(engine: FormEngine, render: () => T): T {
	const previous = owningEngine;
	owningEngine = engine;
	try {
		return render();
	} finally {
		owningEngine = previous;
	}
}

/** Engine currently being rendered inside {@link renderWithOwningFormEngine}. */
export function peekOwningFormEngine(): FormEngine | undefined {
	return owningEngine;
}

/** @remarks Synchronous container renders inherit the owning form's SSR snapshot. */
let owningValues: Record<string, unknown> | undefined;

export function peekOwningConstraintValues(): Record<string, unknown> | undefined {
	return owningValues;
}

export function renderWithConstraintValues<T>(values: Record<string, unknown> | undefined, render: () => T): T {
	const previous = owningValues;
	owningValues = values ?? previous;
	try {
		return render();
	} finally {
		owningValues = previous;
	}
}

/** @remarks Synchronous container renders inherit the form's start values, so a field inside a group or a nested array renders the value the client's container starts from. */
let owningInitialValues: Record<string, unknown> | undefined;

export function peekOwningInitialValues(): Record<string, unknown> | undefined {
	return owningInitialValues;
}

export function renderWithInitialValues<T>(values: Record<string, unknown> | undefined, render: () => T): T {
	const previous = owningInitialValues;
	owningInitialValues = values ?? previous;
	try {
		return render();
	} finally {
		owningInitialValues = previous;
	}
}

/** @remarks Synchronous container renders inherit the server container's row ids, so a nested array renders the rows the client's container will hold. */
let owningRowIds: Readonly<Record<string, readonly string[]>> | undefined;

export function peekOwningRowIds(): Readonly<Record<string, readonly string[]>> | undefined {
	return owningRowIds;
}

export function renderWithRowIds<T>(
	rowIds: Readonly<Record<string, readonly string[]>> | undefined,
	render: () => T,
): T {
	const previous = owningRowIds;
	owningRowIds = rowIds ?? previous;
	try {
		return render();
	} finally {
		owningRowIds = previous;
	}
}

/** @remarks Synchronous container renders inherit the participation of the values the server rendered, so a nested field is shown, disabled and required as the client's container will say. */
let owningParticipation: Pick<Participation, 'fields'> | undefined;

export function peekOwningParticipation(): Pick<Participation, 'fields'> | undefined {
	return owningParticipation;
}

export function renderWithParticipation<T>(
	participation: Pick<Participation, 'fields'> | undefined,
	render: () => T,
): T {
	const previous = owningParticipation;
	owningParticipation = participation ?? previous;
	try {
		return render();
	} finally {
		owningParticipation = previous;
	}
}

/**
 * The text of each field's server error, by field path, for a server render of a refused submission.
 *
 * @remarks Set by `FormInstance` on the server only; a client render leaves it unset, as its container paints the errors.
 */
let owningFieldErrors: Readonly<Record<string, string>> | undefined;

export function peekOwningFieldErrors(): Readonly<Record<string, string>> | undefined {
	return owningFieldErrors;
}

export function renderWithFieldErrors<T>(errors: Readonly<Record<string, string>> | undefined, render: () => T): T {
	const previous = owningFieldErrors;
	owningFieldErrors = errors ?? previous;
	try {
		return render();
	} finally {
		owningFieldErrors = previous;
	}
}

/**
 * The server error of the element being rendered, which its field host prints.
 *
 * @remarks Set for each element, `undefined` included, so a field inside a group never shows the group's error.
 */
let owningFieldError: string | undefined;

export function peekOwningFieldError(): string | undefined {
	return owningFieldError;
}

export function renderWithFieldError<T>(error: string | undefined, render: () => T): T {
	const previous = owningFieldError;
	owningFieldError = error;
	try {
		return render();
	} finally {
		owningFieldError = previous;
	}
}

/**
 * The held result of a derivation by id, for a server render to print the elements bound to it with.
 *
 * @remarks Set by `FormInstance` on the server only, from a runtime that is never mounted, so a synchronous derivation answers and an asynchronous one is `idle` with reason `unmounted`, as the React renderer's first render reads it. A client render leaves it unset: the host of a bound element reads its runtime.
 */
let owningDerivedReader: ((id: string) => DerivedResult | undefined) | undefined;

export function peekOwningDerivedReader(): ((id: string) => DerivedResult | undefined) | undefined {
	return owningDerivedReader;
}

export function renderWithDerivedReader<T>(
	read: ((id: string) => DerivedResult | undefined) | undefined,
	render: () => T,
): T {
	const previous = owningDerivedReader;
	owningDerivedReader = read ?? previous;
	try {
		return render();
	} finally {
		owningDerivedReader = previous;
	}
}

/** What a container passes down to the elements it renders as its children. */
export interface ContainerState {
	readonly disabled: boolean;
	/** Whether a renderer of the container disabled it whatever the form says. */
	readonly ownDisabled?: boolean;
	readonly required: boolean;
}

let owningContainerState: ContainerState | undefined;

export function peekOwningContainerState(): ContainerState | undefined {
	return owningContainerState;
}

/**
 * @remarks
 * Unlike the other scopes, `undefined` is not inherited: the state reaches the children a container renders and no
 * further, since a child that is a container itself decides what it passes on.
 */
export function renderWithContainerState<T>(state: ContainerState | undefined, render: () => T): T {
	const previous = owningContainerState;
	owningContainerState = state;
	try {
		return render();
	} finally {
		owningContainerState = previous;
	}
}
