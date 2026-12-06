import { getAppearanceAttributes } from '@schema-engine/layout';
import { getSlotConfig } from '@schema-engine/forms/recipes';
import { CardShellConfigSchema, type CardShellConfig } from '@schema-engine/forms/recipes/built-in';
import type { FormShellProps } from '@schema-engine/forms-react/primitives';

/**
 * Styles live in `stack-shell.css`, which the app imports through `recipes.css`.
 *
 * @remarks
 * The wizard declares a `shell` slot with the card's `appearance` and `bare-controls` declares none, so the shell config
 * may be missing. A `surface` pick frames the stack as it frames a card; without one it stays frameless.
 */
export function StackShell({ slots, viewConfig }: FormShellProps) {
	const shell: CardShellConfig | undefined = getSlotConfig(viewConfig, 'shell', CardShellConfigSchema);

	return (
		<div className="se-stack-shell" {...getAppearanceAttributes(shell?.appearance)}>
			{slots.header}
			{slots.progress}
			{slots.content}
			{slots.actions}
		</div>
	);
}
