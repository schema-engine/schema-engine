/** Shared child-element key used by containers (fieldset, array, and custom). */
export const ELEMENT_CHILDREN_KEY = 'elements' as const;

export function getElementChildren(config: object): unknown[] | undefined {
	if (!(ELEMENT_CHILDREN_KEY in config)) return undefined;
	const children = (config as { elements?: unknown }).elements;
	return Array.isArray(children) ? children : undefined;
}

export function withElementChildren<T extends object>(config: T, children: unknown[]): T {
	return { ...config, [ELEMENT_CHILDREN_KEY]: children };
}

/** A copy of a config without its `elements`, for an element that declares no child path and so holds none. */
export function withoutElementChildren<T extends object>(config: T): Omit<T, typeof ELEMENT_CHILDREN_KEY> {
	const { [ELEMENT_CHILDREN_KEY]: _children, ...rest } = config as T & { [ELEMENT_CHILDREN_KEY]?: unknown };
	return rest;
}
