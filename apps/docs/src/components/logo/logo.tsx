import type { JsxRenderable } from '@ecopages/jsx';

/**
 * The Schema Engine mark and name, which the kit's header renders inside its home link.
 *
 * @remarks The name never wraps and steps down to `text-base` below the `sm` breakpoint: at 24px it wrapped to two lines on a phone and doubled the header's height.
 */
export function Logo(): JsxRenderable {
	return (
		<span class="flex gap-2 items-center whitespace-nowrap text-base sm:text-2xl font-semibold font-heading">
			<svg aria-hidden="true" width="25" height="25" viewBox="0 0 24 24" fill="none">
				<rect x="3" y="3" width="18" height="18" rx="4" stroke="currentColor" stroke-width="1.5" />
				<path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
			</svg>
			Schema Engine
		</span>
	);
}
