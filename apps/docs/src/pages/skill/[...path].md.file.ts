import { eco } from '@ecopages/core';
import { HttpError } from '@ecopages/core/errors';
import { fileSystem } from '@ecopages/file-system';
import { findSkillFile, listSkillFiles } from '@/lib/docs/agent-skill-files';

/** The skill at `/skill/<file>`, read from the folder the kit publishes under `/.well-known/agent-skills/`. */
export default eco.file({
	paths: async ({ appConfig }) =>
		(await listSkillFiles(appConfig.absolutePaths.srcDir)).map((file) => ({
			params: { path: file.replace(/\.md$/u, '').split('/') },
		})),
	content: async ({ params, appConfig }) => {
		const segments = [params.path ?? []].flat();
		const file = findSkillFile(appConfig.absolutePaths.srcDir, segments);
		if (!file) throw HttpError.NotFound(`No skill file at /skill/${segments.join('/')}.md.`);
		return fileSystem.readFile(file);
	},
});
