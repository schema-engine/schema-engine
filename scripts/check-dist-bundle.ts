import { bundle, entryFixtures, quickStartFixture } from './dist-bundle.ts';

const kilobytes = (bytes: number): string => `${(bytes / 1024).toFixed(1)} KB`;

/**
 * Fails when a bundle of a built package holds a zod locale, and prints what each entry weighs.
 *
 * @remarks
 * `sideEffects: false` lets a bundler drop an unused module, not an unused member of a namespace object such as
 * zod's `core`, which re-exports every locale. Only a bundle shows whether the built code is shakeable, so this
 * runs after `build:lib`, against `dist`, with esbuild, the bundler that keeps the namespace.
 */
const reports = [];
for (const fixture of [...entryFixtures(), quickStartFixture()]) {
	reports.push(await bundle(fixture));
}

const width = Math.max(...reports.map((report) => report.label.length));
for (const report of reports) {
	process.stdout.write(
		`${report.label.padEnd(width)}  min ${kilobytes(report.minified).padStart(9)}  gzip ${kilobytes(report.gzip).padStart(8)}  brotli ${kilobytes(report.brotli).padStart(8)}\n`,
	);
}

const offenders = reports.filter((report) => report.localeBytes > 0);
if (offenders.length > 0) {
	const lines = offenders.map((report) => `${report.label}: ${report.localeBytes} bytes of zod locales`);
	process.stderr.write(
		`[check-dist-bundle] a bundle holds zod locales the package never loads; read zod members by name, not through z.core:\n${lines.join('\n')}\n`,
	);
	process.exit(1);
}
process.stdout.write(`[check-dist-bundle] ${reports.length} bundles hold no zod locale\n`);
