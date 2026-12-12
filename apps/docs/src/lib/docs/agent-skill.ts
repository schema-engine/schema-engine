/** The skill's `name` in its `SKILL.md` frontmatter, which the folder it is served from must be named after. */
export const SKILL_NAME = 'schema-engine';

/**
 * The folder, relative to the app `srcDir`, that holds the one copy of the skill the site serves.
 *
 * @remarks
 * `scripts/copy-skill.ts` writes it from the packages. The kit's `features.agentSkills` serves it under
 * `/.well-known/agent-skills/schema-engine/`, and the routes of `src/pages/skill/` and `src/pages/skill.txt.file.ts`
 * serve the same files at `/skill/` and index them at `/skill.txt`, the URLs the site served before discovery.
 */
export const SKILL_FOLDER = `skills/${SKILL_NAME}`;

/** One reference of the skill, by its path in the skill folder, such as `reference/forms.md`, and its title. */
export interface SkillIndexEntry {
	readonly file: string;
	readonly title: string;
}

/** The title of a skill file, from its first heading, or its path when it has none. */
export function skillFileTitle(file: string, text: string): string {
	return /^# (.+)$/m.exec(text)?.[1] ?? file;
}

/**
 * The text of `/skill.txt`: the router and each reference at `/skill/<file>`, and the discovery index.
 *
 * @param absolute - Makes a Site Path absolute on the site's origin.
 */
export function renderSkillIndex(references: readonly SkillIndexEntry[], absolute: (path: string) => string): string {
	return [
		'# Schema Engine — agent skill index',
		'',
		'This file points an AI agent to the skill of Schema Engine, a common language for declarative interfaces with forms as its first domain, on top of the Ecopages framework.',
		'',
		'## How to use this file',
		'',
		'- This `skill.txt` file is an index only.',
		'- Read `SKILL.md` first: it defines the core concepts and routes each task to one reference.',
		'- Read a reference only when the task needs it.',
		`- An agent that supports Agent Skills Discovery finds the same skill at ${absolute('/.well-known/agent-skills/index.json')}.`,
		'',
		'## Skills',
		'',
		`- [SKILL.md](${absolute('/skill/SKILL.md')}): the core concepts and the router`,
		...references.map(({ file, title }) => `- [${title}](${absolute(`/skill/${file}`)})`),
		'',
	].join('\n');
}
