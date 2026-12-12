import { createHash } from 'node:crypto';
import { expect, inject, test } from 'vitest';

const baseUrl = inject('docsBaseUrl');

interface DiscoveryIndex {
	$schema: string;
	skills: { name: string; type: string; description: string; url: string; digest: string }[];
}

test('the discovery index lists the skill, whose SKILL.md matches its digest and the one at /skill/', async () => {
	const indexUrl = `${baseUrl}/.well-known/agent-skills/index.json`;
	const response = await fetch(indexUrl);
	expect(response.status).toBe(200);
	const index = (await response.json()) as DiscoveryIndex;
	expect(index.$schema).toBe('https://schemas.agentskills.io/discovery/0.2.0/schema.json');
	expect(index.skills).toHaveLength(1);
	const [skill] = index.skills;
	expect(skill).toMatchObject({ name: 'schema-engine', type: 'skill-md', url: 'schema-engine/SKILL.md' });

	const skillMd = await (await fetch(new URL(skill!.url, indexUrl))).text();
	expect(skill!.digest).toBe(`sha256:${createHash('sha256').update(skillMd).digest('hex')}`);
	expect(await (await fetch(`${baseUrl}/skill/SKILL.md`)).text()).toBe(skillMd);
});

test('skill.txt links files that /skill/ and the discovery folder both serve, word for word', async () => {
	const index = await (await fetch(`${baseUrl}/skill.txt`)).text();
	const paths = [...index.matchAll(/\]\(https?:\/\/[^/)]+(\/skill\/[^)]+)\)/g)].map((match) => match[1]!);
	expect(paths).toContain('/skill/SKILL.md');
	expect(paths.some((path) => path.startsWith('/skill/reference/'))).toBe(true);
	for (const path of paths) {
		const legacy = await fetch(`${baseUrl}${path}`);
		expect(legacy.status, path).toBe(200);
		const discovery = await fetch(
			`${baseUrl}${path.replace('/skill/', '/.well-known/agent-skills/schema-engine/')}`,
		);
		expect(await discovery.text(), path).toBe(await legacy.text());
	}
});
