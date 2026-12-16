import { eco } from '@ecopages/core';
import { docs, SITE_GITHUB } from '@/docs.config';
import { trustPage } from '@/components/trust-page/trust-page';

export default eco.page(
	trustPage({
		name: 'about',
		title: 'About',
		description:
			'About Schema Engine: a common language for describing interfaces and processes as JSON, maintained in the open.',
		body: () => (
			<>
				<h1>About Schema Engine</h1>
				<p>
					Schema Engine is a common language for describing interfaces and processes as JSON. You register
					your own components and actions, and a document names them: a registry resolves them, actions run as
					serializable workflows, and forms are the first domain, with React and Radiant renderers.
				</p>
				<p>
					It is open source, created and maintained by Andrea Zanenghi, and developed in public in the{' '}
					<a href={SITE_GITHUB}>Schema Engine repository</a> on GitHub. The packages (forms, forms-react,
					actions and registry) are published to npm.
				</p>
				<p>
					This site is the Schema Engine documentation. It is built with Ecopages and its docs kit, and the
					documentation guides are also available as Markdown through{' '}
					<a href={docs.urls.href(docs.urls.llmsTxt())}>/llms.txt</a>. Schema Engine is a software project:
					nothing on this site is for sale.
				</p>
			</>
		),
	}),
);
