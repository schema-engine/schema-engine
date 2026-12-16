import { eco } from '@ecopages/core';
import { SITE_ISSUES } from '@/docs.config';
import { trustPage } from '@/components/trust-page/trust-page';

export default eco.page(
	trustPage({
		name: 'contact',
		title: 'Contact',
		description:
			'How to reach the Schema Engine maintainer: GitHub issues for bugs, documentation errors and questions.',
		body: () => (
			<>
				<h1>Contact</h1>
				<p>Schema Engine has no support desk; the work happens on GitHub.</p>
				<ul>
					<li>
						<strong>Bugs and feature requests:</strong> open an issue at{' '}
						<a href={SITE_ISSUES}>github.com/schema-engine/schema-engine/issues</a> with the package
						version, your runtime and a minimal reproduction.
					</li>
					<li>
						<strong>Documentation errors:</strong> open an issue or send a pull request against the page you
						are reading.
					</li>
					<li>
						<strong>Security reports:</strong> do not put the details in a public issue. Open one that only
						asks for a private channel, and the maintainer will arrange how to send them.
					</li>
					<li>
						<strong>Anything else:</strong> open an issue too. This is a small open-source project, so
						replies can take a few days.
					</li>
				</ul>
			</>
		),
	}),
);
