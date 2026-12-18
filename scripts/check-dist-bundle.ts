import path from 'node:path';
import { type BundleReport, localeControl, measureBundle, vacuousBundle } from './bundle-weight.ts';
import { appFixtures, entryFixtures, quickStartFixture } from './dist-bundle.ts';

const kilobytes = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KiB`;

/**
 * What an app bundle may weigh, in bytes.
 *
 * @remarks
 * Compressed sizes are each chunk compressed on its own, as a server sends them. Each limit is about one percent above the size measured when it was set. Raise one for a change that is right and say why in
 * the change; never cut a feature to fit it, and never lower a limit to hide that a change grew the bundle.
 */
interface Budget {
	readonly minified: number;
	readonly gzip: number;
	readonly brotli: number;
}

const BUDGETS: ReadonlyMap<string, Budget> = new Map([
	['radiant app: input, select, submit', { minified: 619_800, gzip: 193_800, brotli: 163_900 }],
	['radiant app: schemaFormRegistrations', { minified: 739_100, gzip: 219_700, brotli: 181_900 }],
]);

/**
 * Fails when a bundle of a built package holds a zod locale, and prints what each entry weighs.
 *
 * @remarks
 * `sideEffects: false` lets a bundler drop an unused module, not an unused member of a namespace object such as
 * zod's `core`, which re-exports every locale. Only a bundle shows whether the built code is shakeable, so this
 * runs after `build:lib`, against `dist`, with esbuild, the bundler that keeps the namespace.
 *
 * A pass must mean something, so the check first measures a control that reads `z.core` and requires it to hold
 * locales, and then requires every bundle to be non-empty and, for the entries that read zod, to hold zod.
 */
const control = await measureBundle(localeControl(path.resolve(import.meta.dirname, '../packages/forms')));
if (control.localeBytes === 0) {
	process.stderr.write(
		`[check-dist-bundle] the control that reads z.core holds no zod locale, so a bundle with none proves nothing: the locale folder or the match changed\n`,
	);
	process.exit(1);
}

const fixtures = [...entryFixtures(), quickStartFixture(), ...appFixtures()];
const reports: BundleReport[] = await Promise.all(fixtures.map((fixture) => measureBundle(fixture)));

const width = Math.max(...reports.map((report) => report.label.length));
for (const report of reports) {
	process.stdout.write(
		`${report.label.padEnd(width)}  min ${kilobytes(report.minified).padStart(9)}  gzip ${kilobytes(report.gzip).padStart(8)}  brotli ${kilobytes(report.brotli).padStart(8)}\n`,
	);
}

const overBudget = reports.flatMap((report) => {
	const budget = BUDGETS.get(report.label);
	if (!budget) return [];
	const measures: [string, number, number][] = [
		['first load', report.minified, budget.minified],
		['first load gzip', report.gzip, budget.gzip],
		['first load brotli', report.brotli, budget.brotli],
	];
	return measures.flatMap(([name, measured, limit]) => {
		process.stdout.write(
			`[check-dist-bundle] ${report.label}: ${name} ${kilobytes(measured)} of ${kilobytes(limit)}${measured > limit ? ' OVER' : ''}\n`,
		);
		return measured > limit ? [`${report.label}: ${name} ${measured} bytes, limit ${limit}`] : [];
	});
});
if (overBudget.length > 0) {
	process.stderr.write(`[check-dist-bundle] a bundle is over its budget:\n${overBudget.join('\n')}\n`);
	process.exit(1);
}

const vacuous = reports.flatMap((report, index) => {
	const problem = vacuousBundle(report, fixtures[index]?.reachesZod ?? false);
	return problem === undefined ? [] : [problem];
});
if (vacuous.length > 0) {
	process.stderr.write(`[check-dist-bundle] a bundle proves nothing:\n${vacuous.join('\n')}\n`);
	process.exit(1);
}

const offenders = reports.filter((report) => report.localeBytes > 0);
if (offenders.length > 0) {
	const lines = offenders.map((report) => `${report.label}: ${report.localeBytes} bytes of zod locales`);
	process.stderr.write(
		`[check-dist-bundle] a bundle holds zod locales the package never loads; read zod members by name, not through z.core:\n${lines.join('\n')}\n`,
	);
	process.exit(1);
}
process.stdout.write(
	`[check-dist-bundle] ${reports.length} bundles hold no zod locale, and the control that reads z.core holds ${control.localeBytes} bytes\n`,
);
