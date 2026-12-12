import { fileSystem } from '@ecopages/file-system';
import { path } from '@ecopages/file-system/path';
import { SKILL_FOLDER } from './agent-skill';

/** The skill folder under the app `srcDir`. */
export function skillRoot(srcDir: string): string {
	return path.join(srcDir, SKILL_FOLDER);
}

/** The Markdown files of the skill, relative to its folder, sorted, such as `SKILL.md` and `reference/forms.md`. */
export async function listSkillFiles(srcDir: string): Promise<string[]> {
	const files = await fileSystem.glob(['**/*.md'], { cwd: skillRoot(srcDir) });
	return files.map((file) => path.fromNative(file)).toSorted();
}

/**
 * The file of the skill at `segments`, the path without `.md`, or `undefined` when the skill has none there.
 *
 * @remarks
 * An empty or dot segment is refused, so a request cannot reach a file outside the skill folder.
 */
export function findSkillFile(srcDir: string, segments: readonly string[]): string | undefined {
	if (segments.length === 0 || segments.some((segment) => segment === '' || segment.startsWith('.'))) {
		return undefined;
	}
	const file = path.join(skillRoot(srcDir), `${segments.join('/')}.md`);
	return fileSystem.exists(file) ? file : undefined;
}
