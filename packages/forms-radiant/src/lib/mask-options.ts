/**
 * The slot definitions of a `masked-input` as Radiant UI's masking takes them: each character mapped to a regular
 * expression, from the regular-expression source the config holds.
 *
 * @remarks
 * The contract checks every key and source, so a source that does not compile never reaches here.
 */
export function toMaskDefinitions(
	definitions: Record<string, string | RegExp> | undefined,
): Record<string, RegExp> | undefined {
	if (!definitions) return undefined;
	return Object.fromEntries(
		Object.entries(definitions).map(([key, definition]) => [
			key,
			typeof definition === 'string' ? new RegExp(definition) : definition,
		]),
	);
}
