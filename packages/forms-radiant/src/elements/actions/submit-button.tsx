import { RuiButton } from '@ecopages/radiant-ui/button';
import { mergeControlProps } from '@schema-engine/forms';
import { mergeFieldGridHost } from '../../hooks/grid-styles.js';
import type { SubmitButtonProps } from './submit-button.types.js';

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
	/**
	 * Only a button with a `grid` config is a grid item: any other stays a plain child of its grid, which gives it the
	 * full row of a subgrid.
	 */
	const host = grid ? mergeFieldGridHost(grid, style) : undefined;

	return (
		<RuiButton
			{...mergeControlProps(
				{
					type: 'submit' as const,
					disabled,
					class: host ? ['se-form-field', host.className, className].filter(Boolean).join(' ') : className,
					'data-se-theme': host?.themeId,
					style: host?.style ?? style,
					id,
					name,
				},
				htmlAttributes,
			)}
			on:click={onClick}
		>
			{label}
		</RuiButton>
	);
}
