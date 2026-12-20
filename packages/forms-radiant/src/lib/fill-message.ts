/**
 * A message with each `{name}` it holds replaced by the value of that name, such as `'Character {index} of {count}'`.
 *
 * @remarks
 * One pass with a function replacer, so a value holding a placeholder or a `$` pattern, as a file name may, is written
 * as it is. A name with no value stays in the text.
 */
export function fillMessage(message: string, values: Readonly<Record<string, string | number>>): string {
	return message.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
		Object.hasOwn(values, name) ? String(values[name]) : placeholder,
	);
}
