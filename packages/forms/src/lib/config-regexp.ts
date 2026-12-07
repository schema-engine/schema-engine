/**
 * A regular expression written in a form config, compiled the one way the engine reads it: in Unicode mode (the `u`
 * flag).
 *
 * @remarks
 * Unicode mode makes `\p{L}` a Unicode property, not the text `p{L}`, and `.` match an astral character whole. It is
 * stricter than the default: an identity escape such as `\-` outside a class or `\_` anywhere, and a lone `]` or `{`,
 * are syntax errors, and it throws a `SyntaxError` for them. Every reader of an author's pattern, the config check
 * included, compiles it here, so a pattern the check accepts is the pattern the rule runs.
 */
export function configRegExp(source: string): RegExp {
	return new RegExp(source, 'u');
}
