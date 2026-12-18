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
 * The cycles of a graph that run through a derivation: at least one for each group of nodes that read each other.
 *
 * @param edges - For each node, the nodes it reads, in the order it declares them
 * @param roots - The derivation nodes in document order, which are where the search starts and which decide where a cycle is reported
 *
 * @remarks
 * A depth-first search from each root in order finds a cycle where it meets a node of its own path. A cycle that no
 * derivation is part of (fields whose constraints read each other) is not a derivation cycle and is left to whoever owns
 * that check. It is reported at the input edge of the cycle whose derivation comes first in `roots`, so the place does
 * not depend on where the search happened to enter. A set of nodes that form one cycle is listed once, whichever way in.
 * A node that was left once the search finished with it is not entered again, so a group in which several cycles cross may
 * have some of them unlisted; each group gets at least one, which is what makes the form invalid.
 */
export function findCycles(edges: ReadonlyMap<string, readonly GraphEdge[]>, roots: readonly string[]): GraphCycle[] {
	const done = new Set<string>();
	const path: string[] = [];
	const onPath = new Set<string>();
	const cycles: GraphCycle[] = [];
	const seen = new Set<string>();

	const visit = (node: string): void => {
		if (done.has(node)) return;
		path.push(node);
		onPath.add(node);
		for (const edge of edges.get(node) ?? []) {
			if (onPath.has(edge.to)) record(path.slice(path.indexOf(edge.to)));
			else visit(edge.to);
		}
		onPath.delete(node);
		path.pop();
		done.add(node);
	};

	const record = (nodes: readonly string[]): void => {
		const key = [...nodes].toSorted().join('\n');
		if (seen.has(key)) return;
		seen.add(key);
		const owned = nodes.flatMap((from, position) => {
			const to = nodes[(position + 1) % nodes.length];
			const edge = edges.get(from)?.find((candidate) => candidate.to === to && candidate.input !== undefined);
			return edge?.input === undefined ? [] : [{ from, input: edge.input }];
		});
		const first = owned.toSorted((a, b) => roots.indexOf(a.from) - roots.indexOf(b.from))[0];
		if (first) cycles.push({ nodes, at: first });
	};

	for (const root of roots) visit(root);
	return cycles;
}
