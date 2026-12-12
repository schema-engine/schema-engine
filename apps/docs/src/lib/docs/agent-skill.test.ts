import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { findSkillSources } from '../../../scripts/skill-sources';
import { renderSkillIndex, SKILL_FOLDER, SKILL_NAME, skillFileTitle } from './agent-skill';

const absolute = (path: string) => `https://example.com${path}`;

test('the skill folder is named after the name the router gives the skill, as discovery requires', async () => {
	const router = readFileSync((await findSkillSources()).router, 'utf8');
	expect(router).toMatch(new RegExp(`^---\\nname: ${SKILL_NAME}\\n`));
	expect(SKILL_FOLDER.split('/').at(-1)).toBe(SKILL_NAME);
});

test('skill.txt links the router and each reference at /skill/, and the discovery index', () => {
	const index = renderSkillIndex([{ file: 'reference/forms.md', title: 'Forms' }], absolute);
	expect(index).toContain('- [SKILL.md](https://example.com/skill/SKILL.md)');
	expect(index).toContain('- [Forms](https://example.com/skill/reference/forms.md)');
	expect(index).toContain('https://example.com/.well-known/agent-skills/index.json');
});

test('a reference is titled by its first heading, or by its path without one', () => {
	expect(skillFileTitle('reference/forms.md', 'intro\n# Forms engine\n## Part')).toBe('Forms engine');
	expect(skillFileTitle('reference/forms.md', 'no heading')).toBe('reference/forms.md');
});
