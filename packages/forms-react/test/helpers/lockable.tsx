import { createContext, use, type ComponentType, type ReactNode } from 'react';

/** What a screen does to a field already on it: the props it turns on. */
export interface Lock {
	disabled?: true;
	readOnly?: true;
}

const LockContext = createContext<Lock>({});

/**
 * Renders `Field` with the lock its {@link LockProvider} holds.
 *
 * @remarks A form starts over on a new config, so a field is locked under an open popup by the props of its element, not by its config.
 */
export function lockable<Props extends object>(Field: ComponentType<Props>) {
	return function Lockable(props: Props) {
		return <Field {...props} {...use(LockContext)} />;
	};
}

export function LockProvider({ lock, children }: { lock: Lock; children: ReactNode }) {
	return <LockContext value={lock}>{children}</LockContext>;
}
