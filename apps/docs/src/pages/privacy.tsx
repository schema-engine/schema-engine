import { eco } from '@ecopages/core';
import { SITE_ISSUES } from '@/docs.config';
import { trustPage } from '@/components/trust-page/trust-page';

export default eco.page(
	trustPage({
		name: 'privacy',
		title: 'Privacy',
		description: 'What schema-engine.com, the Schema Engine documentation site, collects about you.',
		body: () => (
			<>
				<h1>Privacy</h1>
				<p>
					This page describes what schema-engine.com, the Schema Engine documentation site, collects about
					you. It has no accounts, forms that send data to us or advertising.
				</p>
				<p>
					The site measures page views with a self-hosted Umami analytics instance. It records the pages you
					visit, your referrer, browser, operating system and country. Umami does not set cookies and does not
					follow you across other sites. The analytics only runs on schema-engine.com.
				</p>
				<p>
					Your colour-scheme choice and the pages you recently opened from search, kept under{' '}
					<code>schema-engine-docs:search</code>, are saved in your browser's local storage and never sent to
					us. The demo forms run entirely in your browser: nothing you type in them is transmitted, because
					their submits are answered by a mocked fetch in the browser and never sent to a server. Only the
					Live save example keeps what you type: its own mock server holds its drafts and saved values in
					local storage, so a draft survives a reload. The other demo forms store no draft and no consent
					flag, because the auto-save of their engine waits for a consent the site never grants. Search runs
					in your browser against a file the site serves, so your queries are not transmitted. The site is
					delivered through Cloudflare, which processes request data such as your IP address to serve and
					protect the site under its own privacy policy.
				</p>
				<p>
					To ask about or request removal of data, open an issue at{' '}
					<a href={SITE_ISSUES}>github.com/schema-engine/schema-engine/issues</a>. Issues are public, so leave
					personal details out of it.
				</p>
			</>
		),
	}),
);
