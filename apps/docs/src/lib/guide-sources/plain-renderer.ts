import {
	createFormRuntime,
	type FormEngineRuntime,
	type FormValues,
	type NormalizedFormConfig,
} from '@schema-engine/forms';
import { issueText } from '@schema-engine/forms/state-container';

/**
 * Draws the first step of a form into `root`: a text field and an error for each named element, and a submit button.
 *
 * @returns Stops the form: the runtime revokes any command in flight, and the markup is removed.
 *
 * @remarks
 * The runtime owns the values, the validation and the submission. This renderer only forwards what the user did to the
 * container and paints what the container reports. It needs no `sync`, because every control writes to the
 * container as the user types.
 */
export function renderForm(
	engine: FormEngineRuntime,
	config: NormalizedFormConfig,
	root: HTMLElement,
	onSubmit: (values: FormValues) => void,
): () => void {
	const form = document.createElement('form');
	form.noValidate = true;

	/**
	 * Whether a `blur` is the window or tab losing focus, which is no leave: focus goes to no element, and the control
	 * is still the active element.
	 */
	const windowBlur = (event: FocusEvent) => event.relatedTarget === null && document.activeElement === event.target;

	let moving = false;
	/** @remarks `focus` fires before `focus()` returns, so the flag is up for the listener. */
	const moveFocus = (control: HTMLElement | null | undefined) => {
		moving = true;
		try {
			control?.focus();
		} finally {
			moving = false;
		}
	};

	const runtime = createFormRuntime({
		engine,
		config,
		onSubmit,
		host: {
			focus: (paths) =>
				moveFocus(
					form.querySelector<HTMLElement>(paths.map((path) => `[name="${CSS.escape(path)}"]`).join(',')),
				),
		},
	});
	const { container } = runtime;
	const errors = new Map<string, HTMLElement>();

	for (const element of config.steps[0]?.elements ?? []) {
		const { name } = element;
		if (!name) continue;
		const label = document.createElement('label');
		const control = document.createElement('input');
		control.name = name;
		control.addEventListener('input', () => container.setValue(name, control.value));
		control.addEventListener('focus', () => container.focus(name, { source: moving ? 'program' : 'user' }));
		control.addEventListener('blur', (event) => {
			if (!windowBlur(event)) container.blur(name);
		});
		const error = document.createElement('p');
		error.role = 'alert';
		errors.set(name, error);
		label.append(element.label ?? name, control);
		form.append(label, error);
	}

	const submit = document.createElement('button');
	submit.textContent = 'Send';
	form.append(submit);
	form.addEventListener('submit', (event) => {
		event.preventDefault();
		void runtime.submit();
	});

	const paint = () => {
		const { errors: issues } = container.getSnapshot();
		for (const [name, output] of errors) {
			const issue = issues[name];
			output.textContent = (issue && issueText(issue, name, runtime.formatIssue)) ?? '';
		}
	};
	const unsubscribe = container.subscribe(paint);
	const unmount = runtime.mount();

	root.append(form);
	return () => {
		unsubscribe();
		unmount();
		form.remove();
	};
}
