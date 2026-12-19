import { Button } from '@/components/ui/button';
import { useFieldHost, useFormContext } from '@schema-engine/forms-react/hooks';
import { isSubmissionBusy, mergeControlProps } from '@schema-engine/forms';
import type { SubmitButtonProps } from './submit-button.types';

export function SubmitButton({
	label,
	disabled,
	onClick,
	className,
	id,
	name,
	htmlAttributes,
	grid,
	style,
}: SubmitButtonProps) {
	const { formState } = useFormContext();
	const isSubmitting = isSubmissionBusy(formState.submission.status);
	const host = useFieldHost(grid, style);
	/**
	 * Only a button with a `grid` config is a grid item: any other stays a plain child of its grid, which gives it the
	 * full row of a subgrid.
	 */
	const itemHost = grid ? host : { className: '', style };
	const hostClasses = itemHost.className.split(' ').filter(Boolean);
	/** Inside `FormElement` the host already has the config's class; otherwise the prop gives it. */
	const ownClasses = className?.split(' ').filter((name) => !hostClasses.includes(name)) ?? [];

	return (
		<Button
			data-se-control
			{...mergeControlProps(
				{
					...itemHost,
					type: 'submit' as const,
					disabled: isSubmitting || disabled,
					'aria-busy': isSubmitting,
					className: [...hostClasses, ...ownClasses].join(' ') || undefined,
					id,
					name,
				},
				htmlAttributes,
			)}
			onClick={onClick}
		>
			{isSubmitting ? 'Submitting...' : label}
		</Button>
	);
}
