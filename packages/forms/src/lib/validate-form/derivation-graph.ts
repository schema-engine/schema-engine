/** An edge to the node a node reads. `input` names the input of the derivation that makes it, for an edge a derivation owns. */
export interface GraphEdge {
	readonly to: string;
	readonly input?: string;
}

/** A cycle: its nodes in reading order, and the derivation input to report it at. */
export interface GraphCycle {
	readonly nodes: readonly string[];
	readonly at: { readonly from: string; readonly input: string };
}

/**
 * The cycles of a graph that run through a derivation: one for each group of nodes that read each other and include one.
 *
 * @param edges - For each node, the nodes it reads, in the order it declares them
 * @param roots - The derivation nodes in document order, which decide where a cycle is reported
 *
 * @remarks
 * A group is a strongly connected component of the graph: every node of it reaches every other. A group that no derivation
 * is part of (fields whose constraints read each other) is not a derivation cycle and is left to whoever owns that check.
 * In a group with a derivation, the cycle is reported at the first derivation of `roots` that reads a node of the group by
 * an input of its own, and lists the shortest way back to it, so the place does not depend on where a search happened to
 * enter. A group is listed once, however many cycles cross in it.
 */
export function findCycles(edges: ReadonlyMap<string, readonly GraphEdge[]>, roots: readonly string[]): GraphCycle[] {
	const nodes = new Set<string>(edges.keys());
	for (const list of edges.values()) for (const { to } of list) nodes.add(to);

	const index = new Map<string, number>();
	const low = new Map<string, number>();
	const stack: string[] = [];
	const onStack = new Set<string>();
	const groups: string[][] = [];
	let counter = 0;

	const connect = (node: string): void => {
		index.set(node, counter);
		low.set(node, counter);
		counter += 1;
		stack.push(node);
		onStack.add(node);
		for (const { to } of edges.get(node) ?? []) {
			if (!index.has(to)) {
				connect(to);
				low.set(node, Math.min(low.get(node)!, low.get(to)!));
			} else if (onStack.has(to)) low.set(node, Math.min(low.get(node)!, index.get(to)!));
		}
		if (low.get(node) !== index.get(node)) return;
		const group: string[] = [];
		let member: string | undefined;
		do {
			member = stack.pop()!;
			onStack.delete(member);
			group.push(member);
		} while (member !== node);
		groups.push(group);
	};

	for (const node of nodes) if (!index.has(node)) connect(node);

	const cycles: GraphCycle[] = [];
	for (const group of groups) {
		const inGroup = new Set(group);
		for (const from of roots.filter((root) => inGroup.has(root))) {
			const edge = (edges.get(from) ?? []).find(
				(candidate) => candidate.input !== undefined && inGroup.has(candidate.to),
			);
			if (!edge?.input) continue;
			cycles.push({ nodes: [from, ...wayBack(edges, edge.to, from, inGroup)], at: { from, input: edge.input } });
			break;
		}
	}
	return cycles.toSorted((a, b) => roots.indexOf(a.at.from) - roots.indexOf(b.at.from));
}

/** The nodes of the shortest way from `start` to `target` inside `group`, `start` first and `target` left out. */
function wayBack(
	edges: ReadonlyMap<string, readonly GraphEdge[]>,
	start: string,
	target: string,
	group: ReadonlySet<string>,
): string[] {
	if (start === target) return [];
	const via = new Map<string, string>();
	const queue = [start];
	via.set(start, start);
	for (let head = 0; head < queue.length; head += 1) {
		const node = queue[head]!;
		for (const { to } of edges.get(node) ?? []) {
			if (!group.has(to) || via.has(to)) continue;
			via.set(to, node);
			if (to === target) {
				const way: string[] = [];
				for (let step = node; step !== start; step = via.get(step)!) way.unshift(step);
				return [start, ...way];
			}
			queue.push(to);
		}
	}
	return [start];
}
