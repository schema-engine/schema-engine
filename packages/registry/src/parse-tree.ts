import type { StandardSchemaV1 } from '@standard-schema/spec';
import { safeParseNode, type NodeLookup, type ParseOptions, type RegistryIssue } from './parse-node.js';
import { RegistryError } from './registry-error.js';
import type { Accepted, AcceptedOf, CheckLookup, NodeData, TreeRegistration } from './tree-types.js';
import type { StandardSchemaIssue } from './standard-schema.js';
import type { ChildPath } from './types.js';

/**
 * One node of a validated document: its registration, its data, where it sits and its children.
 *
 * @remarks
 * `$type` is the node's own, repeated at the top for the same reason as on {@link SafeParseNodeResult}: checking it
 * narrows `registration` and `data` together. `data` is the node's composed data: the schema output with each child
 * path replaced by the data of the children found there, so it is the same object the parent's data holds at that
 * position, and `tree.data` is the whole parsed document. `children` has one entry per child path the registration
 * declares, in declaration order, each `{ keys, nodes }` with `nodes` empty when the node holds none there, in document
 * order. Find an entry by its `keys`, compared key by key and never by index or by a joined string (`['a.b']` and
 * `['a', 'b']` are two paths), or read `data`, which is typed per path. `TAll` is the whole union of registrations, so a child is typed by what its
 * path accepts, or by the whole union without `accepts`.
 */
export type ParsedNode<
	TAll extends TreeRegistration,
	TRegistration extends TreeRegistration = TAll,
> = TRegistration extends unknown
	? {
			$type: TRegistration['$type'];
			registration: TRegistration;
			data: NodeData<TAll, TRegistration>;
			path: NonNullable<StandardSchemaIssue['path']>;
			children: ParsedChildren<TAll, TRegistration['childPaths']>;
		}
	: never;

/** The `children` of a node: a tuple over the declared child paths, each `nodes` typed by its `accepts`. */
type ParsedChildren<TAll extends TreeRegistration, TPaths> = TPaths extends readonly ChildPath[]
	? {
			readonly [I in keyof TPaths]: TPaths[I] extends ChildPath
				? { keys: TPaths[I]['keys']; nodes: readonly ParsedNode<TAll, Accepted<TAll, TPaths[I]>>[] }
				: never;
		}
	: readonly [];

/**
 * One node of a document that has issues: its registration, its own schema output, its data when its subtree parsed,
 * where it sits and the children that parsed.
 *
 * @remarks
 * `output` is exactly what {@link safeParseNode} returned for the node. No child data is written into it, so a child
 * slot holds whatever the parent's schema returned there (the authored items, for an opaque slot), including children
 * that failed or were pruned. `data` is the node's composed data, as on a {@link ParsedNode}, and is `undefined` when
 * the node's own schema passed but something below it failed, was pruned or was no node. `children` has the type of
 * a {@link ParsedNode}'s: one `{ keys, nodes }` entry per child path the registration declares, in declaration order,
 * with `nodes` holding the children that parsed in document order, each with its own `path` and typed by the path's
 * `accepts`. A child that failed is missing, so the issues, not the position in `nodes`, say where it was. Read the
 * children from `children`, never from a slot of `output`.
 */
export type PartialNode<
	TAll extends TreeRegistration,
	TRegistration extends TreeRegistration = TAll,
> = TRegistration extends unknown
	? {
			$type: TRegistration['$type'];
			registration: TRegistration;
			output: StandardSchemaV1.InferOutput<TRegistration['schema']>;
			data: NodeData<TAll, TRegistration> | undefined;
			path: NonNullable<StandardSchemaIssue['path']>;
			children: PartialChildren<TAll, TRegistration['childPaths']>;
		}
	: never;

/** The `children` of a partial node: the tuple of a {@link ParsedNode}'s, over the nodes that parsed. */
type PartialChildren<TAll extends TreeRegistration, TPaths> = TPaths extends readonly ChildPath[]
	? {
			readonly [I in keyof TPaths]: TPaths[I] extends ChildPath
				? { keys: TPaths[I]['keys']; nodes: readonly PartialNode<TAll, Accepted<TAll, TPaths[I]>>[] }
				: never;
		}
	: readonly [];

/**
 * What {@link safeParseTree} returns: the tree of a document with no issue, or every issue found and the nodes that
 * parsed.
 *
 * @remarks
 * `tree` on the failure branch is present exactly when the root's own schema passed, and is absent when the root
 * failed, was not accepted or has no registration.
 */
export type SafeParseTreeResult<TAll extends TreeRegistration, TRoot extends TreeRegistration = TAll> =
	| { success: true; tree: ParsedNode<TAll, TRoot> }
	| { success: false; issues: RegistryIssue[]; tree?: PartialNode<TAll, TRoot> };

/**
 * The registrations a root may be: those `accepts` names, but only when the options type has `accepts`, not when it
 * only may.
 */
type RootOf<TAll extends TreeRegistration, TOptions> = TOptions extends {
	readonly accepts: readonly (infer TName)[];
}
	? AcceptedOf<TAll, TName>
	: TAll;

/**
 * What a call of {@link safeParseTree} may be told: {@link ParseOptions} and a hook for a rule over the whole document.
 *
 * @remarks
 * `refine` is only here, not on {@link ParseOptions}, which {@link safeParseNode} shares: a node cannot see its
 * document. `TTree` is the tree the hook is given: for {@link safeParseTree}, any node of the lookup, parsed or partial.
 *
 * It is not narrowed by a literal `accepts`, although the result is. The narrowed root is read from the options type,
 * so a hook typed by it would make the options type depend on itself, and TypeScript then types the hook's parameter
 * as the loosest tree. A hook narrows by `$type`, as it does to read a child.
 */
export interface ParseTreeOptions<
	TType extends string = string,
	TTree = ParsedNode<TreeRegistration> | PartialNode<TreeRegistration>,
> extends ParseOptions<TType> {
	/**
	 * A check of a rule that spans nodes, such as ids unique across the document or a reference to a node elsewhere.
	 * It returns the issues it finds, or an empty list.
	 *
	 * @remarks
	 * Called once, with the root, and only when the root's own schema passed, so a call that has no `tree` never calls
	 * it. The issues it returns keep their own `code` and `path`, and follow the registry's own, in the order returned.
	 * A node's `path` already starts with `path`, so a hook copies it. Any issue makes the call fail. A throw from the
	 * hook is not caught.
	 *
	 * The hook is given the {@link ParsedNode} when the registry found no issue, and the {@link PartialNode} when it
	 * found some, which is the `tree` the failed result carries. When the hook is the first to find an issue, the
	 * failed result's `tree` is the same document converted to a {@link PartialNode}: the nodes it holds are new
	 * objects, with the same `data`, `registration` and `path`.
	 */
	readonly refine?: (tree: TTree) => readonly RegistryIssue[];
}

/**
 * A node the walk kept, in the shape of a {@link ParsedNode}, which the success path returns as it is.
 *
 * @remarks
 * `data` is the composed data, and is `undefined` exactly when something below the node failed, was pruned or was no
 * node: a complete node's data is always an object, so `data !== undefined` is the completeness test and the node
 * carries no flag. The schema output of a node whose `data` is not that same object is kept apart, in the walk's
 * `outputs`, so a node costs no field the caller would see.
 */
interface WalkedNode {
	$type: string;
	registration: TreeRegistration;
	data: unknown;
	path: NonNullable<StandardSchemaIssue['path']>;
	children: { keys: readonly string[]; nodes: WalkedNode[] }[];
}

interface PartialRuntimeNode {
	$type: string;
	registration: TreeRegistration;
	output: unknown;
	data: unknown;
	path: NonNullable<StandardSchemaIssue['path']>;
	children: { keys: readonly string[]; nodes: PartialRuntimeNode[] }[];
}

/**
 * The {@link PartialNode} shape of a walked tree, built without recursion so that a document as deep as the walk can
 * handle converts too.
 *
 * @remarks
 * A node's `output` is its entry in `outputs`, or its `data` when it has none: a node with no child to write has the
 * schema output itself as `data`.
 */
function toPartial(root: WalkedNode, outputs: ReadonlyMap<WalkedNode, unknown>): PartialRuntimeNode {
	const partialOf = (node: WalkedNode): PartialRuntimeNode => ({
		$type: node.$type,
		registration: node.registration,
		output: outputs.get(node) ?? node.data,
		data: node.data,
		path: node.path,
		children: [],
	});
	const top = partialOf(root);
	const pending: [WalkedNode, PartialRuntimeNode][] = [[root, top]];
	for (let next = pending.pop(); next; next = pending.pop()) {
		const [source, target] = next;
		for (const { keys, nodes } of source.children) {
			const kept: PartialRuntimeNode[] = [];
			target.children.push({ keys, nodes: kept });
			for (const child of nodes) {
				const converted = partialOf(child);
				kept.push(converted);
				pending.push([child, converted]);
			}
		}
	}
	return top;
}

type PlainObject = Record<PropertyKey, unknown>;

function isRecord(value: unknown): value is PlainObject {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is PlainObject {
	if (!isRecord(value)) return false;
	const prototype: unknown = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

/**
 * The value an object holds at keys, through own entries only, or `undefined` when an intermediate is absent or not an
 * object that `isObject` accepts.
 *
 * @remarks
 * Only own keys count: a key a plain object inherits, such as `constructor`, is no child.
 */
function valueAt(
	root: PlainObject,
	keys: readonly string[],
	isObject: (value: unknown) => value is PlainObject,
): unknown {
	let current: unknown = root;
	for (const key of keys) {
		if (!isObject(current) || !Object.hasOwn(current, key)) return undefined;
		current = current[key];
	}
	return current;
}

/**
 * Set an own, enumerable entry.
 *
 * @remarks
 * A plain assignment under the key `__proto__` would replace the object's prototype instead of adding an entry.
 */
function setOwn(target: PlainObject, key: string, value: unknown): void {
	Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

/**
 * A copy of a node's schema output with each child slot replaced, without touching the output.
 *
 * @remarks
 * The output shares references with the authored document (a loose object returns the authored array), so it is
 * never written to. The root and each object on a path are shallow-copied once, and two paths with a shared prefix
 * share that copy.
 */
function withChildData(
	output: PlainObject,
	writes: readonly { keys: readonly string[]; value: unknown }[],
): PlainObject {
	const root: PlainObject = { ...output };
	const copies = new Set<object>([root]);
	for (const { keys, value } of writes) {
		let current = root;
		for (const key of keys.slice(0, -1)) {
			let next = current[key] as PlainObject;
			if (!copies.has(next)) {
				next = { ...next };
				copies.add(next);
				setOwn(current, key, next);
			}
			current = next;
		}
		setOwn(current, keys[keys.length - 1]!, value);
	}
	return root;
}

/**
 * Check a whole document, node by node, without throwing for a bad document.
 *
 * @param registry - Where each node's `$type` finds its registration
 * @param root - The document's root node, as it arrived
 * @param options - Where the root sits in a larger document (`path`, which starts every issue's `path`), which
 * `$type`s the root may have (`accepts`) and a hook for a rule over the whole document (`refine`), see
 * {@link ParseTreeOptions}
 *
 * @remarks
 * Each node goes through {@link safeParseNode} with its full path, and `accepts` of the position it sits in (the
 * option for the root, the child path's own below), so the issues are those of one node, at the position the document
 * has them. A registration says where its children are with `childPaths`, each path read from the node as authored:
 *
 * | Value at the child path | Result |
 * | --- | --- |
 * | key absent, or an intermediate absent or not an object | no children; `data` keeps the schema output there |
 * | `undefined` | no children, as absent |
 * | `null` or another primitive | issue `registry/not-a-node` at the path |
 * | an object | one child |
 * | an array | each item is a child, at `[...path, index]`; an item that is not an object is an issue |
 * | an empty array | no children; `data` holds `[]` |
 * | anything but an array or a missing value, on a path that sets `list` | issue `registry/not-a-list` at the path |
 *
 * A node that contains itself is `registry/contains-itself`. A node whose own schema fails is not walked further, but
 * its siblings still are, so one call reports every issue of the document. When there are none, `tree.data` is the
 * parsed document, each node's schema output with the children's data at its child paths, in document order. When
 * there are issues, `tree` is a {@link PartialNode} of the nodes that parsed, present exactly when the root's own
 * schema passed: every node whose own schema passed and whose parent was kept, with `output`, `data` (`undefined`
 * where something below the node failed) and `children`, typed as on the success branch. A failed node, a child the
 * slot does not accept and the edge of a cycle are left out. Each child is parsed once, from the authored value, and
 * the authored document and the schema outputs are never written to.
 *
 * A rule that spans nodes (ids unique across the document, a reference to a node elsewhere) goes in `options.refine`,
 * which is called once, with the root, when the root's own schema passed: with the {@link ParsedNode} when the registry
 * found no issue, and with the {@link PartialNode} the failed result carries when it found some. The issues it returns
 * are appended after the registry's own, in the order returned and with their own `code` and `path`, and any of them
 * fails the call. When the hook is the first to find an issue, `tree` is the {@link PartialNode} of the tree the hook
 * saw, built from the same data. The hook is not called when the root failed, and an exception it throws propagates.
 *
 * The parent schema owns, at a child path, whether the value may be missing, list or single, and list bounds; it does
 * not own the children, whose data replaces whatever the schema returned there. For each node it parses, `safeParseTree`
 * holds the schema to that contract and throws a {@link RegistryError} when it breaks it, since that is a bug of the
 * registration and no issue of the document: `'schema-changes-type'` when the output is not a plain object whose own
 * `$type` equals the node's, and `'schema-breaks-child-path'` when, where the document fills a child path, the output
 * lacks the keys down to it as plain objects or the same cardinality (an array of the same length for an array, an
 * object for an object), or when, where the document leaves a path empty, the output holds anything but nothing,
 * `undefined` or `[]`: a default that holds nodes. A transform of the parent at a filled slot (a reorder, say) is
 * discarded, not detected, so slots stay opaque to the parent's schema.
 *
 * The result is typed from the registrations: with a literal `accepts` the root narrows, and `tree.data` types each
 * child path by what it accepts. The walk itself reads registrations through one widened view of the lookup, and
 * the function returns the tree through one cast to that type: every node in it was built from a registration of the
 * lookup by its own `$type`, which TypeScript cannot follow at runtime.
 *
 * @throws {RegistryError} Code `'schema-changes-type'` or `'schema-breaks-child-path'`, as above
 * @throws {Error} When a registration's schema validates asynchronously, as {@link safeParseNode} does, and when
 * `accepts` is an empty list
 */
export function safeParseTree<
	TAll extends TreeRegistration,
	const TOptions extends ParseTreeOptions<TAll['$type'], ParsedNode<TAll> | PartialNode<TAll>> = ParseTreeOptions<
		TAll['$type'],
		ParsedNode<TAll> | PartialNode<TAll>
	>,
>(
	registry: NodeLookup<TAll> & CheckLookup<TAll>,
	root: unknown,
	options?: TOptions,
): SafeParseTreeResult<TAll, RootOf<TAll, TOptions>> {
	const lookup: NodeLookup<TreeRegistration> = registry;
	const issues: RegistryIssue[] = [];
	const outputs = new Map<WalkedNode, unknown>();
	const label = lookup.kind === undefined ? '' : `${lookup.kind} `;

	const kind = lookup.kind === undefined ? {} : { kind: lookup.kind };

	function brokenSlot(type: string, keys: readonly string[]): RegistryError {
		return new RegistryError(
			'schema-breaks-child-path',
			`${label}'${type}' schema output does not keep the child path '${keys.join('.')}' as the document has it.`,
			{ ...kind, $type: type, childPath: keys },
		);
	}

	function walk(
		node: unknown,
		nodePath: NonNullable<StandardSchemaIssue['path']>,
		ancestors: readonly unknown[],
		accepts: readonly string[] | undefined,
	): WalkedNode | undefined {
		if (ancestors.includes(node)) {
			issues.push({ code: 'registry/contains-itself', message: 'A node cannot contain itself.', path: nodePath });
			return undefined;
		}
		const parsed = safeParseNode(lookup, node, { path: nodePath, accepts });
		if (!parsed.success) {
			issues.push(...parsed.issues);
			return undefined;
		}
		const { $type: type, registration } = parsed;
		const output: unknown = parsed.data;
		if (!isPlainObject(output) || !Object.hasOwn(output, '$type') || output.$type !== type) {
			throw new RegistryError(
				'schema-changes-type',
				`${label}'${type}' schema output must keep its $type '${type}'.`,
				{ ...kind, $type: type },
			);
		}

		const authored = node as PlainObject;
		const trail = [...ancestors, node];
		const groups: WalkedNode['children'] = [];
		const writes: { keys: readonly string[]; value: unknown }[] = [];
		let complete = true;
		for (const { keys, accepts: childAccepts, list } of registration.childPaths ?? []) {
			const nodes: WalkedNode[] = [];
			groups.push({ keys, nodes });
			const slot = valueAt(authored, keys, isRecord);
			const held = valueAt(output, keys, isPlainObject);
			const childPath = [...nodePath, ...keys];
			if (slot === undefined) {
				if (held !== undefined && !(Array.isArray(held) && held.length === 0)) {
					throw brokenSlot(type, keys);
				}
			} else if (list === true && !Array.isArray(slot)) {
				issues.push({ code: 'registry/not-a-list', message: 'Expected a list of nodes.', path: childPath });
				complete = false;
			} else if (Array.isArray(slot)) {
				if (!Array.isArray(held) || held.length !== slot.length) throw brokenSlot(type, keys);
				let kept = 0;
				for (let index = 0; index < slot.length; index += 1) {
					const child = walk(slot[index], [...childPath, index], trail, childAccepts);
					if (child) {
						nodes.push(child);
						if (child.data !== undefined) kept += 1;
					}
				}
				if (kept === slot.length) {
					writes.push({ keys, value: nodes.map((item) => item.data) });
				} else {
					complete = false;
				}
			} else if (isRecord(slot)) {
				if (!isRecord(held)) throw brokenSlot(type, keys);
				const child = walk(slot, childPath, trail, childAccepts);
				if (child) {
					nodes.push(child);
					if (child.data !== undefined) writes.push({ keys, value: child.data });
					else complete = false;
				} else {
					complete = false;
				}
			} else {
				issues.push({
					code: 'registry/not-a-node',
					message: 'Expected a node or a list of nodes.',
					path: childPath,
				});
				complete = false;
			}
		}
		let data: unknown;
		if (complete) data = writes.length === 0 ? output : withChildData(output, writes);
		const kept: WalkedNode = { $type: type, registration, data, path: nodePath, children: groups };
		if (data !== output) outputs.set(kept, output);
		return kept;
	}

	function asResult(result: unknown): SafeParseTreeResult<TAll, RootOf<TAll, TOptions>> {
		return result as SafeParseTreeResult<TAll, RootOf<TAll, TOptions>>;
	}

	const walked = walk(root, options?.path ?? [], [], options?.accepts);
	if (!walked) return asResult({ success: false, issues });
	const found =
		walked.data !== undefined && issues.length === 0
			? asResult({ success: true, tree: walked })
			: asResult({ success: false, issues, tree: toPartial(walked, outputs) });
	const refined = found.tree && options?.refine?.(found.tree);
	if (!refined?.length) return found;
	for (const issue of refined) issues.push(issue);
	return asResult({ success: false, issues, tree: found.success ? toPartial(walked, outputs) : found.tree });
}
