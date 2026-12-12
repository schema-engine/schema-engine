import { eco } from '@ecopages/core';
import type { JsxRenderable } from '@ecopages/jsx';
import { DocsHtml, docsColorSchemeBootScript } from '@ecopages/docs-kit/layouts';
import { docs } from '@/docs.config';

/**
 * The Umami analytics tag of schema-engine.com.
 *
 * @remarks
 * A plain external script in the head, outside the Html's `dependencies`, so the build neither bundles nor rewrites
 * it. The browser router keeps a head script whose `src` is already in the document, so it loads once per visit.
 * `data-domains` limits counting to the production domain, so local runs and preview deployments send nothing.
 */
const ANALYTICS = (
	<script
		defer
		src="https://analytics.andeeplus.com/script.js"
		data-website-id="f1e53569-72d6-4d73-8606-6722d45e94ac"
		data-domains="schema-engine.com"
	></script>
);

export default eco.html<JsxRenderable>({
	dependencies: {
		stylesheets: ['../styles/tailwind.css'],
		scripts: [
			{ content: docsColorSchemeBootScript(docs) },
			{ src: '@ecopages/docs-kit/elements', ssr: true },
			{ src: '../components/docs-shell/docs-shell.script.ts', ssr: true },
			'@ecopages/docs-kit/client',
		],
	},
	render: (props) => (
		<DocsHtml
			docs={docs}
			{...props}
			headContent={
				<>
					{ANALYTICS}
					{props.headContent}
				</>
			}
		/>
	),
});
