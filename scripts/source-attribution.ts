import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** One mapping of a generated position to an original one, as a source map's `mappings` write it. */
interface Segment {
	/** The column in the generated line where the mapping starts. */
	readonly column: number;
	readonly source?: number;
	readonly line?: number;
	readonly sourceColumn?: number;
}

/** What a source map holds that attribution reads. */
export interface SourceMapData {
	readonly sources: readonly string[];
	readonly mappings: string;
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/**
 * Decodes the `mappings` of a source map: lines separated by `;`, segments by `,`, each field a base64 variable-length
 * quantity that is a delta from the same field of the segment before it (the column restarts on each line).
 */
export function decodeMappings(mappings: string): Segment[][] {
	let source = 0;
	let line = 0;
	let sourceColumn = 0;
	return mappings.split(';').map((encoded) => {
		let column = 0;
		return encoded === ''
			? []
			: encoded.split(',').map((text): Segment => {
					const fields: number[] = [];
					let value = 0;
					let shift = 0;
					for (const char of text) {
						const digit = BASE64.indexOf(char);
						value += (digit & 31) << shift;
						if (digit & 32) {
							shift += 5;
						} else {
							fields.push(value & 1 ? -(value >> 1) : value >> 1);
							value = 0;
							shift = 0;
						}
					}
					column += fields[0] ?? 0;
					if (fields.length < 4) return { column };
					source += fields[1] ?? 0;
					line += fields[2] ?? 0;
					sourceColumn += fields[3] ?? 0;
					return { column, source, line, sourceColumn };
				});
	});
}

/** Where the module a mapping points into came from: its own source map, found beside it, followed one step further. */
function originalOf(
	file: string,
	line: number,
	column: number,
	cache: Map<string, Segment[][] | null>,
	names: Map<string, string[]>,
): string {
	let lines = cache.get(file);
	if (lines === undefined) {
		const mapFile = `${file}.map`;
		if (existsSync(mapFile)) {
			const map = JSON.parse(readFileSync(mapFile, 'utf8')) as SourceMapData;
			lines = decodeMappings(map.mappings);
			names.set(
				file,
				map.sources.map((source) => path.resolve(path.dirname(mapFile), source)),
			);
		} else {
			lines = null;
		}
		cache.set(file, lines);
	}
	const segments = lines?.[line];
	let found: Segment | undefined;
	for (const segment of segments ?? []) {
		if (segment.column > column) break;
		if (segment.source !== undefined) found = segment;
	}
	return found?.source === undefined ? file : (names.get(file)?.[found.source] ?? file);
}

/**
 * The bytes of generated `code` that each original file contributes, by absolute path.
 *
 * @remarks
 * A bundle of a package's `dist` maps to the chunks of that package, which an esbuild build that does not link its source
 * maps (`sourcemap: 'external'`) never follows back to the files they were built from. Each mapping is therefore looked up
 * in the map beside the file it points into, when there is one, so the bytes land on the module that was written and not
 * on the chunk that happens to hold it. A byte no mapping covers is attributed to nothing.
 */
export function attributeBytes(code: string, map: SourceMapData, mapDirectory: string): Record<string, number> {
	const files = map.sources.map((source) => path.resolve(mapDirectory, source));
	const cache = new Map<string, Segment[][] | null>();
	const names = new Map<string, string[]>();
	const bytes: Record<string, number> = {};
	const generated = code.split('\n');
	decodeMappings(map.mappings).forEach((segments, lineIndex) => {
		const text = generated[lineIndex] ?? '';
		segments.forEach((segment, index) => {
			if (segment.source === undefined || segment.line === undefined || segment.sourceColumn === undefined)
				return;
			const end = segments[index + 1]?.column ?? text.length;
			const length = Buffer.byteLength(text.slice(segment.column, end));
			const file = files[segment.source];
			if (file === undefined || length === 0) return;
			const original = originalOf(file, segment.line, segment.sourceColumn, cache, names);
			bytes[original] = (bytes[original] ?? 0) + length;
		});
	});
	return bytes;
}
