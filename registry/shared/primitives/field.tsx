import type React from 'react';
import { gridElement } from '@schema-engine/layout';
import { useFieldAppearanceAttributes, useFieldClassName, useLayoutTheme } from '@schema-engine/forms-react/hooks';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface FieldErrorProps extends React.ComponentProps<'p'> {}

export function FieldError({ className, ...props }: FieldErrorProps) {
	return (
		<p
			role="alert"
			data-slot="field-error"
			className={cn('text-sm font-normal text-destructive', className)}
			{...props}
		/>
	);
}

interface FieldDescriptionProps extends React.ComponentProps<'p'> {}

export function FieldDescription({ className, ...props }: FieldDescriptionProps) {
	return (
		<p
			data-slot="field-description"
			className={cn('text-sm font-normal text-muted-foreground', className)}
			{...props}
		/>
	);
}

interface FieldRequiredIndicatorProps extends React.ComponentProps<'span'> {}

export function FieldRequiredIndicator({ className, ...props }: FieldRequiredIndicatorProps) {
	return (
		<span className={cn('text-destructive', className)} {...props}>
			*
		</span>
	);
}

interface FieldLabelProps extends React.ComponentProps<typeof Label> {
	htmlFor?: string;
	hiddenLabel?: boolean;
	required?: boolean;
	error?: string;
	errorLabelColor?: boolean;
}

export function FieldLabel({
	htmlFor,
	hiddenLabel = false,
	required = false,
	error,
	errorLabelColor = false,
	children,
	className,
	...props
}: FieldLabelProps) {
	const hasError = !!error;

	return (
		<Label
			htmlFor={htmlFor}
			data-error={hasError}
			data-slot="field-label"
			className={cn(
				'text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
				hiddenLabel && 'sr-only',
				hasError && 'text-destructive',
				errorLabelColor && 'data-[error=true]:text-destructive',
				className,
			)}
			{...props}
		>
			{children}
			{required && <FieldRequiredIndicator />}
		</Label>
	);
}

interface FieldMessageProps extends React.ComponentProps<'p'> {
	type?: 'error' | 'description';
}

export function FieldMessage({ type = 'description', className, ...props }: FieldMessageProps) {
	const isError = type === 'error';

	return isError ? (
		<FieldError className={className} {...props} />
	) : (
		<FieldDescription className={className} {...props} />
	);
}

interface FieldHintProps extends React.ComponentProps<'div'> {
	error?: string;
	/** The field's `errorProps` from `useFormField`: the id the control's `aria-describedby` names. */
	errorProps?: React.ComponentProps<'p'> | null;
	description?: string;
	/** The field's `descriptionProps` from `useFormField`: the id the control's `aria-describedby` names. */
	descriptionProps?: React.ComponentProps<'p'> | null;
	display?: 'alternate' | 'both';
}

/**
 * The description and the error of a field.
 *
 * @remarks
 * With `display="alternate"` the error replaces the description, which stays in the document, hidden: the control's
 * `aria-describedby` names the description for as long as the config has one, so the element it names must exist.
 */
export function FieldHint({
	error,
	errorProps,
	description,
	descriptionProps,
	display = 'alternate',
	className,
	...props
}: FieldHintProps) {
	const hasError = !!error;
	const hasDescription = !!description;

	if (!hasError && !hasDescription) {
		return null;
	}

	return (
		<div className={cn('flex flex-col gap-1', className)} data-slot="field-hint" {...props}>
			{hasDescription && (
				<FieldDescription {...descriptionProps} hidden={display === 'alternate' && hasError}>
					{description}
				</FieldDescription>
			)}
			{hasError && <FieldError {...errorProps}>{error}</FieldError>}
		</div>
	);
}

interface FieldGroupRootProps extends React.ComponentProps<'div'> {
	hasError?: boolean;
}

/**
 * Root wrapper for a single form field on the form grid.
 *
 * @remarks
 * `se-form-field` and `se-grid-item` carry the grid CSS variables consumed by the theme
 * stylesheet the engine generates (`engine.getLayout().css`), and
 * `data-se-theme` scopes them to the owning engine so nested grids stay
 * isolated. Both are set here, so field components never carry the theme id. The element's resolved
 * `appearance` is emitted as `data-se-<axis>` attributes and its authored `className` is applied the same way.
 */
export function FieldGroupRoot({ className, hasError, ...props }: FieldGroupRootProps) {
	const host = gridElement(useLayoutTheme(), 'item');
	const appearance = useFieldAppearanceAttributes();
	const fieldClassName = useFieldClassName();

	return (
		<div
			className={cn('se-form-field', host.className, 'space-y-2', fieldClassName, className)}
			data-slot="field-group-root"
			data-error={hasError ? 'true' : 'false'}
			{...host.attributes}
			{...appearance}
			{...props}
		/>
	);
}

interface FieldInputContainerProps extends React.ComponentProps<'div'> {}

export function FieldInputContainer({ className, ...props }: FieldInputContainerProps) {
	return (
		<div className={cn('flex items-center space-x-2', className)} data-slot="field-input-container" {...props} />
	);
}

interface FieldContentProps extends React.ComponentProps<'div'> {}

export function FieldContent({ className, ...props }: FieldContentProps) {
	return <div className={cn('space-y-1', className)} data-slot="field-content" {...props} />;
}

interface FieldGroupProps {
	label: string;
	htmlFor?: string;
	/**
	 * The label's `id`, for a control that is named through `aria-labelledby` and not through the label's `for`.
	 *
	 * @remarks A React Aria `Select` names its trigger from its value, which hides the label's `for`, so it takes this id as its `aria-labelledby`.
	 */
	labelId?: string;
	hiddenLabel?: boolean;
	required?: boolean;
	description?: string;
	/** The field's `descriptionProps` from `useFormField`. */
	descriptionProps?: React.ComponentProps<'p'> | null;
	error?: string;
	/** The field's `errorProps` from `useFormField`. */
	errorProps?: React.ComponentProps<'p'> | null;
	className?: string;
	children: React.ReactNode;
	style?: React.CSSProperties;
	errorLabelColor?: boolean;
	showDescriptionWithError?: boolean;
	/** The field's `focusProps` from `useFormField`: the root holds every control and popup of the field, so one pair reports its focus and blur. */
	focusProps?: Pick<React.ComponentProps<'div'>, 'onFocus' | 'onBlur'>;
}

export function FieldGroup({
	label,
	htmlFor,
	labelId,
	hiddenLabel = false,
	required = false,
	description,
	descriptionProps,
	error,
	errorProps,
	className,
	children,
	style,
	errorLabelColor = false,
	showDescriptionWithError = false,
	focusProps,
}: FieldGroupProps) {
	const display = showDescriptionWithError ? 'both' : 'alternate';
	const hasError = !!error;

	return (
		<FieldGroupRoot className={className} style={style} hasError={hasError} {...focusProps}>
			<FieldLabel
				id={labelId}
				htmlFor={htmlFor}
				hiddenLabel={hiddenLabel}
				required={required}
				error={error}
				errorLabelColor={errorLabelColor}
			>
				{label}
			</FieldLabel>
			<FieldContent>
				{children}
				<FieldHint
					error={error}
					errorProps={errorProps}
					description={description}
					descriptionProps={descriptionProps}
					display={display}
				/>
			</FieldContent>
		</FieldGroupRoot>
	);
}

interface FieldLegendProps extends React.HTMLAttributes<HTMLElement> {
	/**
	 * The element to render: a `legend` inside a `fieldset`, or a `div` that labels a `role="group"` box
	 * through `aria-labelledby`.
	 */
	as?: 'legend' | 'div';
	description?: string;
}

export function FieldLegend({ as: Element = 'legend', description, className, children, ...props }: FieldLegendProps) {
	return (
		<Element
			className={cn('text-base font-semibold mb-8 pb-3 border-b border-border w-full', className)}
			{...props}
		>
			{children}
			{description && <span className="block text-sm font-normal text-muted-foreground mt-1">{description}</span>}
		</Element>
	);
}

interface FieldSetProps extends React.ComponentProps<'fieldset'> {
	legend?: string;
	description?: string;
	children: React.ReactNode;
}

export function FieldSet({ legend, description, className, children, ...props }: FieldSetProps) {
	return (
		<fieldset className={cn('border-0 p-0 m-0', className)} {...props}>
			{legend && <FieldLegend description={description}>{legend}</FieldLegend>}
			{children}
		</fieldset>
	);
}
