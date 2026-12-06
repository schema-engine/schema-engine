import type { AnyElementRegistration, ContainerKind } from '../types/registration.js';

/**
 * The container semantics an element registration declares: only an input can hold children, so a static element has none.
 */
export function containerKindOf(registration: AnyElementRegistration | undefined): ContainerKind | undefined {
	return registration?.kind === 'input' ? registration.containerKind : undefined;
}

/** Whether an element registration declares the value its element holds: only an input can, and a container does not. */
export function declaresValue(registration: AnyElementRegistration | undefined): boolean {
	return registration?.kind === 'input' && typeof registration.value === 'function';
}
