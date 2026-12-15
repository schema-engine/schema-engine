import { defineDocs } from '@ecopages/docs-kit/config';
import { docsExtraFrontmatterSchema } from './content/docs';
import { SKILL_FOLDER } from './lib/docs/agent-skill';
import { CONTACT_EMAIL } from './lib/docs/site-meta';
import {
	actionsIcon,
	examplesIcon,
	formsIcon,
	formsRadiantIcon,
	formsReactIcon,
	layoutIcon,
	rendererAuthorsIcon,
	registryIcon,
	schemaEngineIcon,
} from './content/section-icons';

/** The repository, linked from the header and the homepage JSON-LD. */
export const SITE_GITHUB = 'https://github.com/schema-engine/schema-engine';

/** Where bugs, documentation errors and feature requests go. */
export const SITE_ISSUES = `${SITE_GITHUB}/issues`;

const APPLE_TOUCH_ICON = '/favicon/apple-touch-icon.png';

/**
 * The docs site: its identity, sections and features.
 *
 * @remarks
 * It loads no build tooling, so the Html, the Pages and the route files import it. A section is the first folder
 * under `src/content/docs`; key order is sidebar order.
 */
export const docs = defineDocs({
	site: {
		title: 'Schema Engine',
		description:
			'JSON-driven, type-safe forms with Zod Mini validation and Standard Schema registrations. Four first-party packages: forms, forms-react, actions, and registry.',
		nav: [{ label: 'Docs', href: '/docs/schema-engine/introduction' }],
		social: [{ label: 'GitHub repository', href: SITE_GITHUB, icon: 'github' }],
		favicon: '/favicon/favicon.svg',
		appleTouchIcon: APPLE_TOUCH_ICON,
		manifest: '/favicon/site.webmanifest',
		image: '/assets/images/default-og.png',
		organization: {
			name: 'Schema Engine',
			url: '/',
			logo: APPLE_TOUCH_ICON,
			email: CONTACT_EMAIL,
			sameAs: [SITE_GITHUB],
		},
		trust: { about: '/about', contact: '/contact', privacy: '/privacy' },
	},
	collection: {
		schema: docsExtraFrontmatterSchema,
		entryType: './src/content/docs#DocsFrontmatter',
	},
	sections: {
		'schema-engine': { title: 'Schema Engine', icon: schemaEngineIcon },
		registry: { title: 'Registry', icon: registryIcon },
		actions: { title: 'Actions', icon: actionsIcon },
		forms: { title: 'Forms', icon: formsIcon },
		'forms-react': { title: 'Forms React', icon: formsReactIcon },
		'forms-radiant': { title: 'Forms Radiant', icon: formsRadiantIcon },
		layout: { title: 'Layout', icon: layoutIcon },
		examples: { title: 'Examples', icon: examplesIcon },
		'renderer-authors': { title: 'Renderer authors', icon: rendererAuthorsIcon },
	},
	features: {
		llmsTxt: {
			title: 'Schema Engine Documentation',
			summary:
				'A common language for describing interfaces and processes as JSON: a registry, serializable actions, forms, and React and Radiant renderers.',
			preambleFile: 'content/llms-preamble.md',
			extraSections: [
				{
					title: 'Agent skill',
					links: [
						{ title: 'Skill index', path: '/skill.txt' },
						{ title: 'SKILL.md: the core concepts and the router', path: '/skill/SKILL.md' },
						{ title: 'Agent Skills Discovery index', path: '/.well-known/agent-skills/index.json' },
					],
				},
			],
		},
		search: { groupBy: 'section', recentStorageKey: 'schema-engine-docs:search' },
		agentSkills: { skills: [SKILL_FOLDER] },
	},
});
