import { describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as z from 'zod/mini';
import {
	createFormEngine,
	defineInput,
	type ConstraintLogic,
	type ElementConfig,
	RequiredRuleSchema,
} from '@schema-engine/forms';
import { FORM_ROOT, selectFieldState } from '@schema-engine/forms/state-container';
import { useFormContext, useWatch } from '@/hooks/form-state';
import { fieldText } from '@/hooks/field-text';
import { useFormField } from '@/hooks/form-state/use-form-field';
import { FormRenderer } from '@/components/internals/form-renderer';
import { ContainerHarness, createTestContainer } from '../utils/container-harness';
import { anyValue } from '../utils/any-value';

function BoundInput({
	name,
	id,
	disabled,
	constraints,
	onRender,
}: {
	name: string;
	id: string;
	disabled?: boolean;
	constraints?: ConstraintLogic[];
	onRender?: () => void;
}) {
	onRender?.();
	const { fieldProps, defaultValue } = useFormField({
		name,
		id,
		$type: 'input',
		disabled,
		constraints,
	});

	return <input data-testid={id} defaultValue={fieldText(defaultValue)} {...fieldProps} />;
}

const rendersWith = (defaults: Record<string, unknown>, options?: Parameters<typeof createTestContainer>[0]) => {
	const container = createTestContainer({ defaults, ...options });
	return {
		container,
		harness: (children: React.ReactNode) => <ContainerHarness container={container}>{children}</ContainerHarness>,
	};
};

describe('useFormField', () => {
	test('registers a field ref so setFocus moves keyboard focus', async () => {
		function FocusHarness() {
			const { setFocus } = useFormContext();
			return (
				<>
					<BoundInput id="email" name="email" />
					<button type="button" onClick={() => setFocus('email')}>
						Focus email
					</button>
				</>
			);
		}
		const { harness } = rendersWith({ email: '' });
		render(harness(<FocusHarness />));

		const input = screen.getByTestId('email');
		expect(input).not.toHaveFocus();

		fireEvent.click(screen.getByRole('button', { name: 'Focus email' }));

		await waitFor(() => expect(input).toHaveFocus());
	});

	test('writes what the widget types into the container', () => {
		const { container, harness } = rendersWith({ email: '' });
		render(harness(<BoundInput id="email" name="email" />));

		fireEvent.change(screen.getByTestId('email'), { target: { value: 'a@b.co' } });

		expect(container.getValue('email')).toBe('a@b.co');
		expect(screen.getByTestId('email')).toHaveValue('a@b.co');
	});

	test('marks a disabled field disabled', () => {
		const { harness } = rendersWith({ visible: 'shown', secret: 'hidden' });
		render(
			harness(
				<>
					<BoundInput id="visible" name="visible" />
					<BoundInput id="secret" name="secret" disabled />
				</>,
			),
		);

		expect(screen.getByTestId('visible')).toBeEnabled();
		expect(screen.getByTestId('secret')).toBeDisabled();
	});

	test('does not re-render an unconstrained field when an unrelated field changes', () => {
		const onRender = vi.fn();
		const { container, harness } = rendersWith({ email: '', nickname: '' });
		render(
			harness(
				<>
					<BoundInput id="email" name="email" />
					<BoundInput id="nickname" name="nickname" onRender={onRender} />
				</>,
			),
		);

		const rendersAfterMount = onRender.mock.calls.length;
		act(() => container.setValue('email', 'a@b.co'));
		fireEvent.change(screen.getByTestId('email'), { target: { value: 'a@b.com' } });

		expect(screen.getByTestId('email')).toHaveValue('a@b.com');
		expect(onRender).toHaveBeenCalledTimes(rendersAfterMount);
	});

	test('marks a field required when its require constraint matches the watched sibling', () => {
		const requireWhenBusiness: ConstraintLogic[] = [
			{ field: 'accountType', operator: 'equals', value: 'business', $type: 'require' },
		];
		const { harness } = rendersWith(
			{ accountType: '', company: '' },
			{
				elements: [
					{ $type: 'input', name: 'accountType' },
					{ $type: 'input', name: 'company', constraints: requireWhenBusiness },
				],
			},
		);
		render(
			harness(
				<>
					<BoundInput id="accountType" name="accountType" />
					<BoundInput id="company" name="company" constraints={requireWhenBusiness} />
				</>,
			),
		);

		expect(screen.getByTestId('company')).not.toBeRequired();

		fireEvent.change(screen.getByTestId('accountType'), { target: { value: 'business' } });

		expect(screen.getByTestId('company')).toBeRequired();
	});
});

describe('the text of an issue', () => {
	const elements = [
		{
			$type: 'input',
			name: 'code',
			rules: [{ $type: 'minLength', value: 8, id: 'code-length' }],
		},
		{ $type: 'input', name: 'note', rules: [{ $type: 'required', message: 'Note is required' }] },
	];

	function Probe({ name }: { name: string }) {
		const field = useFormField({ $type: 'input', name, id: name });
		return (
			<>
				<input aria-label={name} aria-invalid={field.invalid} />
				<output data-testid={`${name}-error`}>{field.error ?? ''}</output>
			</>
		);
	}
	const mount = (formatIssue?: Parameters<typeof ContainerHarness>[0]['formatIssue']) => {
		const container = createTestContainer({
			elements,
			defaults: { code: 'abc', note: '' },
			validationMode: 'onChange',
		});
		render(
			<ContainerHarness container={container} formatIssue={formatIssue}>
				<Probe name="code" />
				<Probe name="note" />
			</ContainerHarness>,
		);
		return container;
	};

	test('is the message the author wrote when no formatter is set', async () => {
		const container = mount();

		await act(async () => container.setValue('note', ''));
		await act(() => container.validate(['note']));

		expect(screen.getByTestId('note-error')).toHaveTextContent('Note is required');
	});

	test('is nothing, never the rule type, when the issue has no message and no formatter is set', async () => {
		const container = mount();

		await act(() => container.validate(['code']));

		expect(selectFieldState(container.getSnapshot(), 'code').error?.type).toBe('minLength');
		expect(screen.getByTestId('code-error')).toBeEmptyDOMElement();
		expect(screen.getByLabelText('code')).toHaveAttribute('aria-invalid', 'true');
	});

	test('is what the formatter says for the issue, with its rule id and params', async () => {
		const formatIssue = vi.fn(
			(issue: { type: string; ruleId?: string; params?: Readonly<Record<string, unknown>> }) =>
				`${issue.ruleId}:${issue.type}:${JSON.stringify(issue.params)}`,
		);
		const container = mount(formatIssue);

		await act(() => container.validate(['code']));

		expect(screen.getByTestId('code-error')).toHaveTextContent('code-length:minLength:{"minLength":8}');
		expect(formatIssue).toHaveBeenCalledWith(expect.objectContaining({ ruleId: 'code-length' }), { path: 'code' });
	});

	test('falls back to the message when the formatter says nothing', async () => {
		const container = mount(() => '');

		await act(() => container.validate(['note']));

		expect(screen.getByTestId('note-error')).toHaveTextContent('Note is required');
	});

	test('hands the engine error, with its type and params, as the raw issue', async () => {
		const container = mount();

		await act(() => container.validate(['code']));

		function RawIssue() {
			const { issue } = useFormField('code');
			return <output data-testid="raw">{`${issue?.type}:${issue?.all.length}`}</output>;
		}
		render(
			<ContainerHarness container={container}>
				<RawIssue />
			</ContainerHarness>,
		);

		expect(screen.getByTestId('raw')).toHaveTextContent('minLength:1');
	});
});

describe('useFormField with a path', () => {
	const elements = [
		{ $type: 'input', name: 'code', rules: [{ $type: 'minLength', value: 8 }] },
		{ $type: 'input', name: 'note' },
	];

	function PathProbe({ path }: { path: string }) {
		const field = useFormField(path);
		return (
			<output data-testid="state">
				{JSON.stringify({
					value: useWatch(path),
					error: field.error,
					invalid: field.invalid,
					isTouched: field.isTouched,
					isDirty: field.isDirty,
					isValidating: field.isValidating,
				})}
			</output>
		);
	}

	function mount(
		path: string,
		formatIssue?: Parameters<typeof ContainerHarness>[0]['formatIssue'],
		defaults: Record<string, unknown> = { code: 'abc', note: '' },
	) {
		const container = createTestContainer({
			elements,
			defaults,
			validationMode: 'onSubmit',
		});
		render(
			<ContainerHarness container={container} formatIssue={formatIssue}>
				<PathProbe path={path} />
			</ContainerHarness>,
		);
		const state = () => JSON.parse(screen.getByTestId('state').textContent ?? '{}');
		return { container, state };
	}

	test('reports the flags of the field as the form changes it', () => {
		const { container, state } = mount('note');
		expect(state()).toMatchObject({ value: '', invalid: false, isTouched: false, isDirty: false });

		act(() => container.setValue('note', 'edited'));
		act(() => container.blur('note'));

		expect(state()).toMatchObject({ value: 'edited', isTouched: true, isDirty: true });
	});

	test('formats the error of the form itself at FORM_ROOT', async () => {
		const { container, state } = mount(FORM_ROOT, (issue) => `said ${issue.type}`, {
			code: 'abcdefghij',
			note: '',
		});
		expect(state()).toMatchObject({ invalid: false });

		const submitted = await container.submit();
		expect(submitted.outcome).toBe('passed');
		if (submitted.outcome !== 'passed') return;
		await act(async () => submitted.setServerErrors({ [FORM_ROOT]: { type: 'down' } }));

		expect(state()).toMatchObject({ invalid: true, error: 'said down' });
	});

	test('returns the state of the path and no value, handler or part derived from a config', () => {
		function Keys() {
			return <output data-testid="keys">{Object.keys(useFormField('note')).sort().join(',')}</output>;
		}
		render(
			<ContainerHarness container={createTestContainer({ defaults: { note: '' } })}>
				<Keys />
			</ContainerHarness>,
		);

		expect(screen.getByTestId('keys')).toHaveTextContent(
			'error,invalid,isDirty,isTouched,isValidating,issue,warning',
		);
	});
});

describe('useFormField with a config', () => {
	function Widget() {
		const field = useFormField({ $type: 'input', name: 'email', id: 'email-id', rules: [{ $type: 'required' }] });
		return (
			<>
				<input data-testid="control" {...field.fieldProps} />
				<label data-testid="label" {...field.labelProps} />
				{field.errorProps ? <p data-testid="alert" {...field.errorProps} /> : null}
			</>
		);
	}

	test('wires the control, label and error to the id of the element', async () => {
		const container = createTestContainer({
			elements: [{ $type: 'input', name: 'email', rules: [{ $type: 'required', message: 'Required' }] }],
			defaults: { email: '' },
		});
		render(
			<ContainerHarness container={container}>
				<Widget />
			</ContainerHarness>,
		);
		expect(screen.getByTestId('control')).toHaveAttribute('id', 'email-id');
		expect(screen.getByTestId('label')).toHaveAttribute('for', 'email-id');
		expect(screen.queryByTestId('alert')).toBeNull();

		await act(() => container.validate());

		expect(screen.getByTestId('control')).toHaveAttribute('aria-invalid', 'true');
		expect(screen.getByTestId('control')).toHaveAttribute('aria-describedby', 'email-id-error');
		expect(screen.getByTestId('alert')).toHaveAttribute('id', 'email-id-error');
		expect(screen.getByTestId('alert')).toHaveAttribute('role', 'alert');
	});

	test('makes the control read-only from the readOnly of its config', () => {
		function ReadOnlyWidget() {
			const field = useFormField({ $type: 'input', name: 'code', id: 'code-id', readOnly: true });
			return <input data-testid="control" {...field.fieldProps} />;
		}
		render(
			<ContainerHarness container={createTestContainer({ defaults: { code: 'A1' } })}>
				<ReadOnlyWidget />
			</ContainerHarness>,
		);

		expect(screen.getByTestId('control')).toHaveAttribute('readonly');
	});

	/** A controlled widget whose button writes `'B2'`, with what the element's own `onChange` hears. */
	function renderControlled(lock: { readonly readOnly?: true; readonly disabled?: true }) {
		const container = createTestContainer({ defaults: { code: 'A1' } });
		const heard = vi.fn((value: string) => expect(container.getSnapshot().values.code).toBe(value));
		function ControlledWidget() {
			const { onChange, value } = useFormField(
				{ $type: 'input', name: 'code', id: 'code-id', ...lock },
				{ controlled: true, onChange: heard },
			);
			return (
				<button type="button" onClick={() => onChange('B2')}>
					{String(value)}
				</button>
			);
		}
		render(
			<ContainerHarness container={container}>
				<ControlledWidget />
			</ContainerHarness>,
		);
		return { container, heard };
	}

	test('writes a controlled value and then tells the onChange option', () => {
		const { container, heard } = renderControlled({});

		fireEvent.click(screen.getByRole('button'));

		expect(container.getSnapshot().values.code).toBe('B2');
		expect(heard).toHaveBeenCalledExactlyOnceWith('B2');
	});

	test.each([{ readOnly: true as const }, { disabled: true as const }])(
		'neither writes nor tells the onChange option while %o',
		(lock) => {
			const { container, heard } = renderControlled(lock);

			fireEvent.click(screen.getByRole('button'));

			expect(container.getSnapshot().values.code).toBe('A1');
			expect(heard).not.toHaveBeenCalled();
		},
	);

	test.each([
		['a list of equal records, in new objects', [{ tag: 'a' }], [{ tag: 'a' }], 0],
		['a list the field does not hold', [{ tag: 'a' }], [{ tag: 'b' }], 1],
		['the single value the field already holds', 'a', 'a', 1],
	])('for %s, tells the onChange option as often as it should', (_, held, written, times) => {
		const container = createTestContainer({ defaults: { tags: held } });
		const heard = vi.fn();
		function ControlledWidget() {
			const { onChange } = useFormField(
				{ $type: 'input', name: 'tags', id: 'tags-id' },
				{ controlled: true, onChange: heard },
			);
			return (
				<button type="button" onClick={() => onChange(written)}>
					Pick
				</button>
			);
		}
		render(
			<ContainerHarness container={container}>
				<ControlledWidget />
			</ContainerHarness>,
		);

		fireEvent.click(screen.getByRole('button'));

		expect(container.getSnapshot().values.tags).toEqual(written);
		expect(heard).toHaveBeenCalledTimes(times);
	});

	test('throws for a config with no name', () => {
		const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		function Nameless() {
			useFormField({ $type: 'input', name: '', id: 'x' });
			return null;
		}

		expect(() =>
			render(
				<ContainerHarness container={createTestContainer({ defaults: {} })}>
					<Nameless />
				</ContainerHarness>,
			),
		).toThrow('missing required "name"');
		errors.mockRestore();
	});
});

describe('useFormField under FormRenderer', () => {
	function ConfiguredInput({ onRender, ...config }: ElementConfig & { onRender?: (name: string) => void }) {
		onRender?.(config.name ?? '');
		const { fieldProps, defaultValue } = useFormField(config);
		return <input data-testid={config.id} defaultValue={fieldText(defaultValue)} {...fieldProps} />;
	}

	function renderForm(fields: ElementConfig[], onRender?: (name: string) => void) {
		const engine = createFormEngine({
			elements: [
				defineInput({
					value: anyValue,
					$type: 'field',
					schema: z.looseObject({ $type: z.literal('field'), id: z.string(), name: z.string() }),
					metadata: { name: 'Field', category: 'input' },
					render: (config: ElementConfig) => <ConfiguredInput {...config} onRender={onRender} />,
				}),
				defineInput({
					value: anyValue,
					$type: 'required-field',
					schema: z.looseObject({ $type: z.literal('required-field'), id: z.string(), name: z.string() }),
					metadata: { name: 'Required field', category: 'input' },
					render: (config: ElementConfig) => <ConfiguredInput {...config} />,
					validations: [
						{
							$type: 'required',
							schema: RequiredRuleSchema,
							metadata: { name: 'Required' },
							category: 'string',
							defaultFor: ['required-field'],
							handler: () => z.string().check(z.minLength(1)),
						},
					],
				}),
				defineInput({
					value: anyValue,
					$type: 'pair',
					schema: z.looseObject({ $type: z.literal('pair'), id: z.string(), name: z.string() }),
					metadata: { name: 'Pair', category: 'input' },
					render: (config: ElementConfig) => (
						<>
							<ConfiguredInput {...config} />
							<ConfiguredInput
								$type="required-field"
								id={`${config.id}-extra`}
								name={`${config.name}Extra`}
							/>
						</>
					),
				}),
			],
		});
		render(
			<FormRenderer
				config={engine.validateForm({ id: 'fields', steps: [{ id: 'main', title: 'Main', elements: fields }] })}
				engine={engine}
			/>,
		);
	}

	test('re-renders a constrained field when the field its constraint reads changes, and not for another', () => {
		const renders: string[] = [];
		renderForm(
			[
				{ $type: 'field', id: 'accountType', name: 'accountType' },
				{ $type: 'field', id: 'other', name: 'other' },
				{
					$type: 'field',
					id: 'company',
					name: 'company',
					constraints: [{ field: 'accountType', operator: 'equals', value: 'business', $type: 'require' }],
				},
			],
			(name) => renders.push(name),
		);
		const companyRenders = () => renders.filter((name) => name === 'company').length;

		const afterMount = companyRenders();
		fireEvent.change(screen.getByTestId('other'), { target: { value: 'x' } });
		expect(companyRenders()).toBe(afterMount);

		fireEvent.change(screen.getByTestId('accountType'), { target: { value: 'business' } });
		expect(screen.getByTestId('company')).toBeRequired();
		expect(companyRenders()).toBeGreaterThan(afterMount);
	});

	test('marks a field required from the default rules registered for its type', () => {
		renderForm([{ $type: 'required-field', id: 'email', name: 'email' }]);

		expect(screen.getByTestId('email')).toBeRequired();
	});

	test('a control bound to another name evaluates its own required state', () => {
		renderForm([{ $type: 'pair', id: 'phone', name: 'phone' }]);

		expect(screen.getByTestId('phone')).not.toBeRequired();
		expect(screen.getByTestId('phone-extra')).toBeRequired();
	});
});
