import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { PopoverTrigger } from '@/components/ui/popover';

/**
 * A popover's trigger, drawn as the app's `Button`.
 *
 * @remarks Radix's trigger takes its button through `asChild`; the other ports' takes `render`.
 */
function PopoverButton(props: ComponentProps<typeof Button>) {
	return (
		<PopoverTrigger asChild>
			<Button {...props} />
		</PopoverTrigger>
	);
}

export { PopoverButton };
