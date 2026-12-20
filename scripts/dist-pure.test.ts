import { buildSync, transformSync } from 'esbuild';
import { describe, expect, test } from 'vitest';
import { unannotatedCalls } from './dist-pure.ts';

const calls = (text: string): string[] => unannotatedCalls('entry.js', text);

describe('unannotatedCalls', () => {
	test('lists a top-level call that is not marked pure, so the check can fail', () => {
		const text = 'import { createRegistry } from "r";\nexport var contracts = createRegistry("Element", []);\n';
		expect(calls(text)).toEqual(['createRegistry("Element", []);']);
	});

	test('lists a call nested in a top-level expression and a new expression', () => {
		expect(calls('var a = [f()];\nvar b = new Set();\n')).toEqual(['f()];', 'new Set();']);
	});

	test('lists a tagged template like a call', () => {
		expect(calls('var a = css`color: red`;\n')).toEqual(['css`color: red`;']);
	});

	test('accepts a call marked pure', () => {
		expect(calls('var a = /* @__PURE__ */ f();\nvar b = /* #__PURE__ */ new Set();\n')).toEqual([]);
	});

	test('lists a tagged template even when it is marked, since a bundler keeps it', () => {
		expect(calls('var a = /* @__PURE__ */ tag`x`;\n')).toEqual(['tag`x`;']);
	});

	test('refuses a mark that an identifier character follows, as a bundler does', () => {
		expect(calls('var a = /* @__PURE__é */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE__中 */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE__$ */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE__1 */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE__ -x */ f();\n')).toEqual([]);
	});

	test('refuses a mark that is not the whole word', () => {
		expect(calls('var a = /* @__PURE__NOT */ f();\n')).toEqual(['f();']);
		expect(calls('var a = /* @__PURE */ f();\n')).toEqual(['f();']);
	});

	test('ignores a call that runs later, inside a function', () => {
		expect(calls('function make() { return f(); }\nvar a = () => g();\n')).toEqual([]);
	});

	describe('a class runs these at definition', () => {
		test('its heritage', () => {
			expect(calls('class A extends mixin() {}\n')).toEqual(['mixin() {}']);
		});

		test('a decorator', () => {
			expect(calls('@register()\nclass A {}\n')).toEqual(['register()']);
			expect(calls('class A { @watch() m() {} }\n')).toEqual(['watch() m() {} }']);
		});

		test('a computed member key', () => {
			expect(calls('class A { [key()]() {} }\n')).toEqual(['key()]() {} }']);
			expect(calls('class A { [key()] = 1; }\n')).toEqual(['key()] = 1; }']);
		});

		test('a static property initializer', () => {
			expect(calls('class A { static x = f(); }\n')).toEqual(['f(); }']);
		});

		test('a static block', () => {
			expect(calls('class A { static { f(); } }\n')).toEqual(['f(); } }']);
		});

		test('a computed key of an object method or accessor inside a static block', () => {
			expect(calls('class A { static { const o = { [key()]() {} }; } }\n')).toEqual(['key()]() {} }; } }']);
			expect(calls('class A { static { const o = { get [key()]() { return 1; } }; } }\n')).toEqual([
				'key()]() { return 1; } }; } }',
			]);
		});
	});

	describe('a class runs these later', () => {
		test('a method, an accessor and the constructor', () => {
			expect(calls('class A { constructor() { f(); } m() { g(); } get x() { return h(); } }\n')).toEqual([]);
		});

		test('an instance property initializer', () => {
			expect(calls('class A { x = f(); }\n')).toEqual([]);
		});
	});
});

describe('a branch that never runs', () => {
	test('a literal false condition skips the branch it guards, and a literal true one skips the else', () => {
		expect(calls('class A { static { if (false) f(); } }\n')).toEqual([]);
		expect(calls('class A { static { if (true) f(); else g(); } }\n')).toEqual(['f(); else g(); } }']);
		expect(calls('var a = false ? f() : 1;\n')).toEqual([]);
		expect(calls('var a = true ? 1 : f();\n')).toEqual([]);
		expect(calls('var a = false && f();\n')).toEqual([]);
		expect(calls('var a = true || f();\n')).toEqual([]);
		expect(calls('var a = true && f();\n')).toEqual(['f();']);
	});

	test('a branch behind a condition that is not a literal is read', () => {
		expect(calls('class A { static { if (flag) f(); } }\n')).toEqual(['f(); } }']);
	});

	test('the output of esbuild for a static block with a dead branch, as a package would build it', () => {
		const { code } = transformSync('class A { static { if (false) f(); } }\nexport { A };\n', {
			loader: 'ts',
			format: 'esm',
			target: 'esnext',
		});
		expect(calls(code)).toEqual([]);
	});
});

const heads = (text: string): (string | undefined)[] => calls(text).map((call) => /^[\w$]+/.exec(call)?.[0]);

describe('what a condition decides', () => {
	test('reads the operands that run and skips only the branch that cannot', () => {
		expect(heads('class A { static { if (f() && false) g(); } }\n')).toEqual(['f']);
		expect(heads('class A { static { if (f() || true) g(); else h(); } }\n')).toEqual(['f', 'g']);
		expect(heads('var a = (f(), false) ? g() : h();\n')).toEqual(['f', 'h']);
		expect(heads('var a = !true ? f() : g();\n')).toEqual(['g']);
		expect(heads('var a = true ?? f();\n')).toEqual([]);
		expect(heads('var a = (void f()) ?? g();\n')).toEqual(['f', 'g']);
	});

	test('keeps an operand that decides nothing', () => {
		expect(heads('class A { static { if (f() && true) g(); } }\n')).toEqual(['f', 'g']);
		expect(heads('var a = f() && g();\n')).toEqual(['f', 'g']);
	});
});

describe('an optional call or chain on a nullish value', () => {
	test('skips the call and its arguments, and reads the callee', () => {
		expect(heads('var a = (void f())?.(g());\n')).toEqual(['f']);
		expect(heads('var a = (void f())?.x(g());\n')).toEqual(['f']);
		expect(heads('var a = null?.(g());\n')).toEqual([]);
		expect(heads('var a = undefined?.x.y(g());\n')).toEqual([]);
	});

	test('reads an optional call whose callee may be defined', () => {
		expect(heads('var a = f()?.(g());\n')).toEqual(['f', 'f', 'g']);
		expect(heads('var a = (void f())(g());\n')).toEqual([undefined, 'f', 'g']);
	});
});

const keeps = (character: string): boolean =>
	buildSync({
		stdin: { contents: `import { f } from 'x'; var a = /* @__PURE__${character} */ f();`, resolveDir: '.' },
		bundle: true,
		write: false,
		format: 'esm',
		external: ['x'],
		logLevel: 'silent',
	}).outputFiles[0]!.text.includes('f()');
describe('the mark boundary against esbuild', () => {
	const characters = [
		'a',
		'b',
		'z',
		'A',
		'Z',
		'0',
		'9',
		'_',
		'$',
		' ',
		'-',
		'*',
		'.',
		'\u00a0',
		'\u00e9',
		'\u4e2d',
		'\u200c',
		'\u200d',
		'\u0301',
		'\u0663',
		'\u00b7',
		'\u0387',
		'\u1369',
		'\u203f',
		'\u2118',
		'\u212e',
		'\u309b',
		'\u088f',
		'\u{1d7ce}',
		'\u{e0100}',
		'\u{10ffff}',
	];

	test.each(characters)('treats a mark followed by %j as esbuild does', (character) => {
		expect(calls(`var a = /* @__PURE__${character} */ f();\n`).length === 1).toBe(keeps(character));
	});
});

describe('a name that shadows a global the scan treats as a constant', () => {
	test('reads a call on a local binding named undefined, which runs', () => {
		expect(heads('class A { static { const undefined = f; undefined?.(); } }\n')).toEqual(['undefined']);
	});

	test('reads a branch behind a local binding named NaN', () => {
		expect(heads('class A { static { const NaN = h; if (NaN) f(); } }\n')).toEqual(['f']);
	});

	test('skips the call of void 0 and of the global undefined', () => {
		expect(heads('var a = (void 0)?.(g());\n')).toEqual([]);
		expect(heads('var a = undefined?.(g());\n')).toEqual([]);
	});
});

describe('a number or string that decides a condition', () => {
	test('skips the branch a falsy literal rules out', () => {
		for (const condition of [
			'0',
			'-0',
			'0.0',
			'0x0',
			'0n',
			"''",
			'""',
			'``',
			'null',
			'NaN',
			'void 0',
			'undefined',
		]) {
			expect(heads(`class A { static { if (${condition}) f(); } }\n`), condition).toEqual([]);
		}
	});

	test('skips the else of a truthy literal', () => {
		for (const condition of ['1', '-1', '0.5', "'a'", '`a`', '1n', '!0']) {
			expect(heads(`class A { static { if (${condition}) f(); else g(); } }\n`), condition).toEqual(['f']);
		}
	});

	test('reads both branches of a condition it cannot decide', () => {
		expect(heads('class A { static { if (x) f(); else g(); } }\n')).toEqual(['f', 'g']);
		expect(heads('class A { static { if (`a${x}`) f(); else g(); } }\n')).toEqual(['f', 'g']);
	});

	test('the output of esbuild for a static block with a falsy literal guard', () => {
		for (const condition of ['0', "''"]) {
			const { code } = transformSync(`class A { static { if (${condition}) f(); } }\nexport { A };\n`, {
				loader: 'ts',
				format: 'esm',
				target: 'esnext',
			});
			expect(code).toContain('f()');
			expect(calls(code), condition).toEqual([]);
		}
	});
});
