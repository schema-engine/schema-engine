/** What a renderer of an element may add to the config it renders, beside `disabled`. */
export interface RendererDisabled {
	/**
	 * Whether the renderer disables the element whatever the form says, so no constraint that releases it enables it.
	 * Pass it with `disabled: true`.
	 */
	ownDisabled?: boolean;
}
