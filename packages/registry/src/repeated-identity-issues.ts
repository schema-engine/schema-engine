import { formatIssuePath } from './format-issue-path.js';
import type { RegistryIssue } from './parse-node.js';

/** A key that must be unique in a list, and where the document authored it. */
export interface Identity {
	/** The value that must not repeat, such as an entry's `id`. */
	readonly key: string;
	/** Where the key sits in the document, as an issue's `path` says it: the path of the key itself (`['actions', 0, 'id']`). */
	readonly path: NonNullable<RegistryIssue['path']>;
}

/** What {@link repeatedIdentityIssues} may be told besides the identities. */
export interface RepeatedIdentityOptions {
	/** What the key is, as the start of the message: `Action id`. Defaults to `Identity`. */
	readonly label?: string;
	/**
	 * Identities that are in the same list but are not among the ones checked, so a key that appears there is already
	 * taken. They are not checked against each other.
	 */
	readonly scope?: readonly Identity[];
}

/** An issue of {@link repeatedIdentityIssues}: `received` is the key that repeats. */
export interface DuplicateIdentityIssue extends RegistryIssue {
	readonly code: 'registry/duplicate-identity';
	readonly received: string;
}

/**
 * The identities of a list that repeat an earlier one: one issue at each repeat, at its own `path`, whose message names
 * the path of the first use.
 *
 * @remarks
 * For a rule the registry cannot see, such as the ids of the entries one dispatch runs, or ids unique across a host's own
 * document from {@link ParseTreeOptions.refine}. The list is in document order, so the first use is the one that comes
 * first; a key used three times gives two issues, both naming the same first path. Keys are compared as exact text. The
 * issue carries `code: 'registry/duplicate-identity'` and the repeated key as `received`.
 *
 * @param identities - The keys to check, each with the path the document authored it at.
 * @param options - The label of the key in the message, and the identities already in scope.
 */
export function repeatedIdentityIssues(
	identities: readonly Identity[],
	{ label = 'Identity', scope = [] }: RepeatedIdentityOptions = {},
): DuplicateIdentityIssue[] {
	const first = new Map<string, Identity['path']>();
	for (const { key, path } of scope) if (!first.has(key)) first.set(key, path);
	const issues: DuplicateIdentityIssue[] = [];
	for (const { key, path } of identities) {
		const earlier = first.get(key);
		if (earlier === undefined) {
			first.set(key, path);
			continue;
		}
		issues.push({
			code: 'registry/duplicate-identity',
			message: `${label} '${key}' is already used at ${formatIssuePath(earlier)}: it must be unique.`,
			path,
			received: key,
		});
	}
	return issues;
}
