import { eco } from '@ecopages/core';
import { fileSystem } from '@ecopages/file-system';
import { path } from '@ecopages/file-system/path';
import { docs } from '@/docs.config';
import { renderSkillIndex, skillFileTitle } from '@/lib/docs/agent-skill';
import { listSkillFiles, skillRoot } from '@/lib/docs/agent-skill-files';

/** `/skill.txt`, an index of the skill's files at `/skill/`. */
export default eco.file({
	content: async ({ appConfig }) => {
		const srcDir = appConfig.absolutePaths.srcDir;
		const references = await Promise.all(
			(await listSkillFiles(srcDir))
				.filter((file) => file !== 'SKILL.md')
				.map(async (file) => ({
					file,
					title: skillFileTitle(file, await fileSystem.readFile(path.join(skillRoot(srcDir), file))),
				})),
		);
		return renderSkillIndex(references, (sitePath) => docs.urls.absolute(sitePath));
	},
});
