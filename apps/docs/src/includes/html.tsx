import { eco } from '@ecopages/core';
import type { JsxRenderable } from '@ecopages/jsx';
import { DOCS_COLOR_SCHEME_BOOT_SCRIPT, DocsHtml } from '@ecopages/docs-kit/layouts';
import { docs } from '@/docs.config';

export default eco.html<JsxRenderable>({
	dependencies: {
		stylesheets: ['../styles/tailwind.css'],
		scripts: [
			{ content: DOCS_COLOR_SCHEME_BOOT_SCRIPT },
			{ src: '@ecopages/docs-kit/elements', ssr: true },
			{ src: '../components/docs-shell/docs-shell.script.ts', ssr: true },
			'@ecopages/docs-kit/client',
		],
	},
	render: (props) => <DocsHtml docs={docs} {...props} />,
});
