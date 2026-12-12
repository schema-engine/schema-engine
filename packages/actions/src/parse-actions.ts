import {
	repeatedIdentityIssues,
	safeParseNode,
	safeParseStandardSchema,
	standardSchema,
	type BaseRegistration,
	type Identity,
	type NodeLookup,
	type RegistryIssue,
	type StandardSchemaIssue,
} from '@schema-engine/registry';
import type { ActionConfigBase, ParsedAction, ParsedActionSequence, TriggerItem } from './types.js';

/** What a domain tells {@link parseActions} about the entries it accepts. */
export interface ParseActionsOptions {
	/**
	 * The triggers an entry may answer: each name with the Standard Schema of its options, or `null` for a trigger without options.
	 *
	 * @remarks
	 * A trigger item is a name or an object `{ trigger, ...options }`; its options are checked by the schema of its trigger,
	 * and an option the schema does not keep is an issue at that option of the item (`[0, 'triggers', 1, 'debounce']`). A name that is not
	 * a key is an issue too. Without this option any name is accepted, and none has options, since the engine cannot know a
	 * domain's triggers. The `defaultTriggers` of a registration are checked against the same schemas when an entry has no `triggers`.
	 *
	 * A trigger takes `debounce` when its schema checks it, for example with {@link debounceSchema}.
	 */
	triggers?: Readonly<Record<string, BaseRegistration['schema'] | null>>;
	/**
	 * Where the list sits in its document. Every issue's `path` starts with it, and so does the path a repeated `id`
	 * message names. Defaults to the list's own root.
	 */
	path?: Identity['path'];
	/**
	 * The ids of entries that run in the same dispatch as this list without being part of it, as {@link actionIdentities}
	 * reads them from the other list. An entry whose `id` is in it is an issue, naming the path the id was authored at.
	 *
	 * @remarks
	 * The list a domain dispatches can be assembled from lists it parses one by one (forms runs the form's `actions`
	 * and the current step's `actions` together), so no single parse sees both. The scope is not checked against itself:
	 * the list it came from is parsed on its own.
	 */
	scope?: readonly Identity[];
}

/** The registrations {@link parseActions} reads: the schema of the action's arguments and, when its metadata has them, its default triggers. */
type ParseableRegistration = Pick<BaseRegistration, 'schema'> & { readonly metadata?: object };

function defaultTriggersOf(registration: ParseableRegistration): readonly unknown[] | undefined {
	const { metadata } = registration;
	return metadata && 'defaultTriggers' in metadata && Array.isArray(metadata.defaultTriggers)
		? metadata.defaultTriggers
		: undefined;
}

/**
 * What {@link parseActions} returns: the parsed sequence, or every issue found.
 *
 * @remarks
 * An issue is a Standard Schema issue whose `path` starts with the index of the entry, then the index inside
 * a group, then the path the schema reported (`[1, 0, 'endpoint']`). Each entry is checked by `safeParseNode`, so its
 * issues sit where that function puts them: an entry that is not an object at the entry, and a missing or unregistered
 * `$type` at `$type`. An unregistered `$type` says where to register it ({@link NodeLookup.hint}). An empty group is an issue at its index.
 * An issue the registry creates has its namespaced `code` (`registry/unregistered-type` with `received`, say); the ones
 * of the engine's own checks have none, except a repeated `id`, which is `registry/duplicate-identity` at the `id` of
 * the later entry. With `options.path` every path starts with it.
 */
export type ParseActionsResult<TConfig extends ActionConfigBase = ActionConfigBase> =
	{ success: true; data: ParsedActionSequence<TConfig> } | { success: false; issues: RegistryIssue[] };

function isRecord(value: unknown): value is Record<PropertyKey, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type IssuePath = NonNullable<StandardSchemaIssue['path']>;

function issueAt(path: IssuePath, message: string): StandardSchemaIssue {
	return { message, path };
}

/**
 * The ids of the entries of an action list, each at the path it is authored at, in dispatch order.
 *
 * @param input - A list as authored or as {@link parseActions} returns it: entries, where an array entry is a group. An
 * entry that is not an object with a non-empty string `id` is left out, since `parseActions` reports it; so is anything
 * that is not a list.
 * @param path - Where the list sits in its document. The path of an id is `[...path, index, 'id']`, or
 * `[...path, index, memberIndex, 'id']` in a group.
 *
 * @remarks
 * The ids the dispatcher checks for repeats are these, and the ones a domain passes as `scope` of the other list it
 * dispatches with this one.
 */
export function actionIdentities(input: unknown, path: Identity['path'] = []): Identity[] {
	if (!Array.isArray(input)) return [];
	const identityOf = (entry: unknown, at: Identity['path']): Identity[] =>
		isRecord(entry) && typeof entry.id === 'string' && entry.id !== ''
			? [{ key: entry.id, path: [...at, 'id'] }]
			: [];
	return input.flatMap((entry: unknown, index) =>
		Array.isArray(entry)
			? entry.flatMap((member: unknown, memberIndex) => identityOf(member, [...path, index, memberIndex]))
			: identityOf(entry, [...path, index]),
	);
}

const DEFAULT_HINT = 'Register it in the action registry.';

/** The envelope keys the engine checks itself; a registration's schema never sees them. */
const BASE_KEYS = ['id', '$type', 'enabled', 'triggers'] as const;

/** What checking the trigger items of one entry gave: the issues, and the items as {@link TriggerItem}s when all passed. */
interface CheckedTriggers {
	readonly issues: StandardSchemaIssue[];
	readonly items?: readonly TriggerItem[];
}

const DEBOUNCE_IN_GROUP = 'A debounced trigger cannot belong to a group: its members share one cancellation.';

function checkTriggerItem(
	raw: unknown,
	at: IssuePath,
	options: ParseActionsOptions | undefined,
	inGroup: boolean,
): { issues: StandardSchemaIssue[]; item?: TriggerItem } {
	const named = typeof raw === 'string';
	if (!named && !(isRecord(raw) && typeof raw.trigger === 'string')) {
		return { issues: [issueAt(at, 'A trigger must be a trigger name or an object with a trigger name.')] };
	}
	const { trigger: name, ...given } = named
		? { trigger: raw }
		: (raw as Record<string, unknown> & { trigger: string });
	const nameAt = named ? at : [...at, 'trigger'];
	const schemas = options?.triggers;
	if (schemas && !Object.hasOwn(schemas, name)) {
		return {
			issues: [issueAt(nameAt, `Unknown trigger '${name}'. Use one of: ${Object.keys(schemas).join(', ')}.`)],
		};
	}
	const schema = schemas?.[name] ?? null;
	const refuse = (key: string) => issueAt([...at, key], `The trigger '${name}' takes no option '${key}'.`);
	let kept: Record<string, unknown> = {};
	const issues: StandardSchemaIssue[] = [];
	if (schema === null) {
		issues.push(...Object.keys(given).map(refuse));
	} else {
		const result = safeParseStandardSchema(schema, given);
		if (!result.success) {
			return { issues: result.error.issues.map((issue) => ({ ...issue, path: [...at, ...(issue.path ?? [])] })) };
		}
		if (!isRecord(result.data)) {
			return { issues: [issueAt(at, `The options of the trigger '${name}' must be an object.`)] };
		}
		kept = result.data;
		issues.push(
			...Object.keys(given)
				.filter((key) => !Object.hasOwn(kept, key))
				.map(refuse),
		);
	}
	const item: TriggerItem = { ...kept, trigger: name };
	if (inGroup && item.debounce !== undefined) issues.push(issueAt([...at, 'debounce'], DEBOUNCE_IN_GROUP));
	return issues.length > 0 ? { issues } : { issues, item };
}

function checkTriggers(
	triggers: unknown,
	at: IssuePath,
	options: ParseActionsOptions | undefined,
	inGroup: boolean,
	placeItem: (index: number) => IssuePath,
): CheckedTriggers {
	if (!Array.isArray(triggers)) {
		return { issues: [issueAt(at, 'triggers must be an array of trigger names or items.')] };
	}
	const issues: StandardSchemaIssue[] = [];
	const items: TriggerItem[] = [];
	const seen = new Set<string>();
	triggers.forEach((raw: unknown, index) => {
		const checked = checkTriggerItem(raw, placeItem(index), options, inGroup);
		issues.push(...checked.issues);
		if (!checked.item) return;
		const { trigger } = checked.item;
		if (seen.has(trigger)) {
			issues.push(
				issueAt(placeItem(index), `The trigger '${trigger}' is listed twice. Give each trigger one item.`),
			);
			return;
		}
		seen.add(trigger);
		items.push(checked.item);
	});
	return issues.length > 0 ? { issues } : { issues, items };
}

/**
 * Checks the keys the engine owns. The trigger items an entry authors are checked and normalized; when it has none,
 * the registration's `defaultTriggers` are checked and normalized the same way and stand in for them, and a registration
 * without any leaves the entry with no triggers.
 */
function checkBase(
	entry: Record<PropertyKey, unknown>,
	type: string,
	defaults: readonly unknown[] | undefined,
	options: ParseActionsOptions | undefined,
	inGroup: boolean,
): CheckedTriggers {
	const issues: StandardSchemaIssue[] = [];
	if (typeof entry.id !== 'string' || entry.id === '') {
		issues.push(issueAt(['id'], 'Action ID must be a non-empty string.'));
	}
	if (entry.enabled !== undefined && typeof entry.enabled !== 'boolean') {
		issues.push(issueAt(['enabled'], 'enabled must be a boolean.'));
	}
	if (entry.triggers !== undefined) {
		const checked = checkTriggers(entry.triggers, ['triggers'], options, inGroup, (index) => ['triggers', index]);
		return { issues: [...issues, ...checked.issues], ...(checked.items ? { items: checked.items } : {}) };
	}
	if (defaults === undefined) return { issues, items: [] };
	const checked = checkTriggers(defaults, [], options, inGroup, () => []);
	issues.push(
		...checked.issues.map((issue) => ({
			path: [],
			message: `The defaultTriggers of '${type}' are invalid: ${issue.message}`,
		})),
	);
	return { issues, ...(checked.items ? { items: checked.items } : {}) };
}

/**
 * The schema of a whole entry: the envelope keys the engine checks, then the remaining keys checked by the
 * registration's schema, merged into the parsed action.
 *
 * @remarks
 * `safeParseNode` runs it only once it has found the registration, so the entry is an object with a registered
 * `$type`. Its issues are relative to the entry; `safeParseNode` puts the entry's path in front.
 */
function entrySchema(
	type: string,
	registration: ParseableRegistration,
	options: ParseActionsOptions | undefined,
	inGroup: boolean,
): BaseRegistration['schema'] {
	const own = registration.schema;
	return standardSchema((value) => {
		const entry = value as Record<PropertyKey, unknown>;
		const checked = checkBase(entry, type, defaultTriggersOf(registration), options, inGroup);
		const { issues } = checked;
		const entries = Object.entries(entry).filter(([key]) => key !== 'triggers');
		const isBase = ([key]: [string, unknown]) => (BASE_KEYS as readonly string[]).includes(key);
		const base: Record<string, unknown> = {
			...(checked.items ? { triggers: checked.items } : {}),
			...Object.fromEntries(entries.filter(isBase)),
		};
		const rest = Object.fromEntries(entries.filter((pair) => !isBase(pair)));
		const result = safeParseStandardSchema(own, rest);
		if (!result.success) return { issues: [...issues, ...result.error.issues] };
		const { data } = result;
		if (!isRecord(data)) {
			const message = `Invalid action configuration for '${type}': the schema must return an object.`;
			return { issues: [...issues, issueAt([], message)] };
		}
		if (issues.length > 0) return { issues };
		return { value: { ...data, ...base, id: entry.id, $type: type } };
	});
}

/**
 * Check serialized actions against their registrations, and return them as {@link ParsedAction}s.
 *
 * @param registry - Where each entry's `$type` finds its registration and schema: a registry of either kind, or any
 * {@link NodeLookup}. Its `hint` ends the message of an unregistered `$type`; without one the sentence is
 * `Register it in the action registry.`
 * @param input - The sequence as it arrived, for example the result of `JSON.parse`: entries, where an array entry is a group
 * @param options - What the domain adds, such as the trigger names it accepts
 *
 * @remarks
 * This is the only way to produce a {@link ParsedAction}, and so the only way to a call of
 * {@link ActionDispatcher.dispatch}. Every entry is checked, so a sequence with two bad entries reports both.
 *
 * Each entry is a node, checked with `safeParseNode` from `@schema-engine/registry` like any other node. The engine
 * owns the keys every entry carries: `id` (a non-empty string), `$type` (a registered one), `enabled` and
 * `triggers`. It checks them itself, then hands the remaining keys to the registration's schema, which describes
 * the action's own arguments only. The result is those keys merged with what the schema returned, so its defaults and
 * transforms apply. Every parsed entry carries its `triggers`, each item an object (`{ trigger }` for a name) that went
 * through the schema of its trigger: an entry without `triggers` gets the `defaultTriggers` of its registration, checked
 * and normalized the same way, or `[]` when it has none. A trigger listed twice in one entry is an issue at its second item, because the dispatcher runs the first match. An item with a `debounce` inside a group is an issue, because
 * the members of a group share one cancellation. An `id` another entry of the list already has is an issue at the `id` of the later entry, a
 * group member in the scope of the surrounding list, whichever lookup the entries come from: the dispatcher reports every
 * result by `actionId`, so the ids of one dispatched list must tell them apart. `options.scope` extends the list with the ids of
 * the entries that run beside it. `TConfig` is the caller's claim about the result; the parse itself checks the schemas, not that claim.
 *
 * @throws {Error} When a registration's schema validates asynchronously, which is a misuse of the registry.
 */
export function parseActions<TConfig extends ActionConfigBase = ActionConfigBase>(
	registry: NodeLookup<ParseableRegistration>,
	input: unknown,
	options?: ParseActionsOptions,
): ParseActionsResult<TConfig> {
	const base = options?.path ?? [];
	if (!Array.isArray(input)) {
		return { success: false, issues: [issueAt(base, 'Actions must be an array.')] };
	}

	const lookup = (inGroup: boolean): NodeLookup<Pick<BaseRegistration, 'schema'>> => ({
		get(type) {
			const registration = registry.get(type);
			return registration && { schema: entrySchema(type, registration, options, inGroup) };
		},
		hint: registry.hint ?? DEFAULT_HINT,
	});
	const entries = lookup(false);
	const members = lookup(true);
	const issues: StandardSchemaIssue[] = [];
	const sequence: Array<ParsedAction<TConfig> | Array<ParsedAction<TConfig>>> = [];
	const collect = (
		entry: unknown,
		path: IssuePath,
		found: NodeLookup<Pick<BaseRegistration, 'schema'>>,
	): ParsedAction<TConfig> | undefined => {
		const parsed = safeParseNode(found, entry, { path });
		if (parsed.success) return parsed.data as ParsedAction<TConfig>;
		issues.push(...parsed.issues);
		return undefined;
	};

	input.forEach((entry: unknown, index) => {
		if (Array.isArray(entry)) {
			if (entry.length === 0) {
				issues.push(issueAt([...base, index], 'A group of actions must hold at least one action.'));
				return;
			}
			const group = entry
				.map((member: unknown, memberIndex) => collect(member, [...base, index, memberIndex], members))
				.filter((action): action is ParsedAction<TConfig> => action !== undefined);
			sequence.push(group);
			return;
		}
		const action = collect(entry, [...base, index], entries);
		if (action) sequence.push(action);
	});

	issues.push(
		...repeatedIdentityIssues(actionIdentities(input, base), { label: 'Action id', scope: options?.scope }),
	);
	if (issues.length > 0) return { success: false, issues };
	return { success: true, data: sequence };
}
