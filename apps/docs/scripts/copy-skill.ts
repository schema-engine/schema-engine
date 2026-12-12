import { copyFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SKILL_FOLDER } from '../src/lib/docs/agent-skill';
import { findSkillSources, type SkillSources } from './skill-sources';

const skillRoot = join(import.meta.dirname, '../src', SKILL_FOLDER);

/**
 * Gathers the skill the packages ship into the one folder the site serves it from.
 *
 * @remarks
 * The router is copied to `SKILL.md` and each package's references to `reference/`. The folder is derived and replaced
 * on every run, so the site always serves the skills of the packages in this repository, the latest version. Nothing
 * in it is edited by hand. The kit serves it under `/.well-known/agent-skills/`, and the site's own routes serve it at
 * `/skill/` and index it at `/skill.txt`.
 */
export async function copySkill(target = skillRoot, sources?: SkillSources): Promise<void> {
	const { router, references } = sources ?? (await findSkillSources());
	await rm(target, { recursive: true, force: true });
	await mkdir(join(target, 'reference'), { recursive: true });
	await copyFile(router, join(target, 'SKILL.md'));
	for (const { name, file } of references) await copyFile(file, join(target, 'reference', name));
	console.log(`[skill] Copied the skill to ${target}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
	await copySkill();
}
