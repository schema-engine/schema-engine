import type { Code, Parent, Root, RootContent } from 'mdast';

const TITLE = /(^|\s)title="([^"]+)"/;

/**
 * A fenced block with its file name: a `div.code-file` around the block, with the name in `data-title`, which the
 * stylesheet draws above the code.
 *
 * @remarks
 * mdast has no node for it, so it is a node type of its own whose `hName` makes it a `div` in HTML. Its child stays
 * a `code` node, which the kit's Pierre plugin highlights as any other fence.
 */
type CodeFile = Parent & {
	type: 'codeFile';
	children: [Code];
	data: { hName: 'div'; hProperties: { className: string[]; dataTitle: string } };
};

function codeFile(code: Code, title: string): CodeFile {
	return {
		type: 'codeFile',
		children: [code],
		data: { hName: 'div', hProperties: { className: ['code-file'], dataTitle: title } },
	};
}

function visit(node: Root | RootContent): void {
	if (!('children' in node)) return;
	const children: (RootContent | CodeFile)[] = node.children;
	children.forEach((child, index) => {
		const title = child.type === 'code' ? TITLE.exec(child.meta ?? '')?.[2] : undefined;
		if (child.type === 'code' && title) {
			children[index] = codeFile(child, title);
			return;
		}
		if (child.type !== 'codeFile') visit(child);
	});
}

/**
 * Shows the file name a fence names in its meta, as in ```` ```ts title="engine.ts" ````, above the highlighted code.
 *
 * @remarks
 * A presentation plugin: the kit's Pierre plugin builds each block's figure from the code alone and drops the fence
 * meta, so the name is kept on a wrapper the plugin leaves in place. Extraction skips presentation plugins, so the
 * Markdown twin keeps `title="..."` on its fences.
 */
export function remarkCodeTitle() {
	return (tree: Root): void => {
		visit(tree);
	};
}
