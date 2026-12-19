import type { ComponentProps } from 'react';
import { Button } from '@/components/ui/button';
import { PopoverTrigger } from '@/components/ui/popover';

/**
 * A popover's trigger, drawn as the app's `Button`.
 *
 * @remarks The Base UI trigger takes its button through `render`; a port whose trigger does not has its own file.
 */
function PopoverButton(props: ComponentProps<typeof Button>) {
	return <PopoverTrigger render={(triggerProps) => <Button {...triggerProps} {...props} />} />;
}

export { PopoverButton };
