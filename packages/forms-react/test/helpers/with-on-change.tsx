import type { ComponentType } from 'react';

/** Renders `Field` with `onChange` as the element's own, which an app's code gives it. */
export function withOnChange<Props extends object>(Field: ComponentType<Props>, onChange: (value: unknown) => void) {
	return function Observed(props: Props) {
		return <Field {...props} onChange={onChange} />;
	};
}
