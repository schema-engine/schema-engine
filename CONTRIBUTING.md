# Contributing

Agent and coding standards live in [AGENTS.md](./AGENTS.md); domain vocabulary in [CONTEXT.md](./CONTEXT.md).

## Setup

```sh
pnpm install
pnpm exec playwright install chromium firefox webkit
```

Node `^24.22.0` or `>=26.0.0` and pnpm 10 are required (the `engines` field of `package.json`). The browser tests of `forms-react`, `forms-radiant` and `docs` run in headless Chromium through Vitest browser mode, which is why Playwright's Chromium is installed. The browser tests of `layout` also run in Firefox and WebKit, because they assert which CSS a browser accepts.

## Branches and releases

- **`next`** is the default branch. Every pull request targets it, and Cloudflare builds a preview of the docs from it.
- **`main`** is what is released. Cloudflare deploys the docs from it, so the live docs always describe the versions on npm.
- **All packages share one version.** They form one `fixed` group in `.changeset/config.json`, so a release bumps every package to the same version, even one with no changes. Two copies of `@schema-engine/registry` in an app split its types, and one number makes a mismatch visible.
- **A user-facing change carries a changeset** (`pnpm changeset`). Keep it to a sentence or two that a reader can scan, and a breaking change to one line of what to do; examples and details belong in the pull request, which the changelog links. When changesets reach `next`, the release workflow opens or refreshes a Version Packages pull request against `next` and dispatches CI on it, since the PR's own `pull_request` run waits for approval when the workflow token made the push.
- **To release:** merge the Version Packages PR into `next`, then merge `next` into `main`, only while [the registry install check](#the-registry-install-check) of that pull request passes. The push to `main` publishes the new versions to npm (trusted publishing) and pushes their tags; the docs deploy from the same push. The publish job refuses to run if a changeset reached `main` without being versioned. The Version Packages PR also regenerates `registry.json` (`pnpm registry:generate` runs in `version-packages`), because every item names the release it belongs to: a tag ref on its same-repo dependencies and a `^<version>` on its `@schema-engine/*` packages.

## Canary builds

A canary is published on demand only. No merge or push publishes one. Dispatch the release workflow on `next`:

```sh
gh workflow run release.yml --ref next
```

When the head of `next` has a pending changeset and a passing CI run, this publishes all six packages under the `canary` dist-tag, built by CI with provenance. The version is the next version the pending changesets calculate, then `-canary-`, the UTC date and time, and the short commit, for example `0.7.1-canary-20261204221742-2e6bfd4`. `latest` is never touched. A commit with no pending changeset publishes nothing; the merge of the Version Packages PR is one, because that merge consumes the changesets.

The same dispatch also runs the Version Packages job, as a push to `next` does: with pending changesets it refreshes the Version Packages PR and runs CI on it again.

Install one, and pin the exact version for a reproducible result:

```sh
pnpm add @schema-engine/forms@canary @schema-engine/registry@canary @schema-engine/layout@canary @schema-engine/actions@canary
pnpm add @schema-engine/forms@0.7.1-canary-20261204221742-2e6bfd4
```

Add every `@schema-engine/*` package you use at `@canary`, so they resolve to one build. The packages depend on each other with `workspace:^`, which pnpm turns into `^<version>` when it publishes, so a canary accepts later canaries of the same version too. `forms-radiant` peers `@ecopages/jsx`, `@ecopages/radiant` and `@ecopages/signals` at `>=0.15.4` and `@ecopages/radiant-ui` at `>=0.8.13`, ranges a canary of those packages does not satisfy; install one with an override or an exact version, and expect a peer warning.

The canary of the last commit before the Version Packages merge is the release candidate. Dispatch it while that commit is the head of `next`: the merge itself has no changeset, so it cannot get one. Before merging the Version Packages PR into `next`, and then `next` into `main`, verify that canary, not a local build, in the docs app and in an app that installs it; name the commit in the release PR and merge nothing into `next` in between.

How it works, in [`release.yml`](./.github/workflows/release.yml) (the file each package's npm trusted publisher names):

- `canary-gate` looks for changeset files at the dispatched commit and, if there are some, waits for the `ci.yml` run of that commit's push to `next` and fails unless it succeeded. A newer dispatch cancels it. After a CI rerun, rerun the failed jobs of the release run for that commit.
- `canary` runs `changeset version --snapshot canary` in the CI checkout only (never committed; a changeset with no packages versions nothing and is skipped), builds with `pnpm build:lib`, runs `pnpm canary:check`, and publishes with `changeset publish --tag canary --no-git-tag`. It is queued, not cancelled, so a started publish finishes; if one fails part way, rerun the failed jobs of the newest run, which versions again and publishes the whole set.
- `canary:check` ([`scripts/check-canary-plan.ts`](./scripts/check-canary-plan.ts)) first refuses, from the manifests alone, a checkout where no package is at a canary version, then reads `changeset publish-plan` and fails unless every package in it is a canary version, the `fixed` group is whole and at one version, no package sets `publishConfig.tag`, every package that publishes from a directory was built at the planned version, and every package already has a published version on npm (it asks the registry with no credentials; an empty answer counts as unpublished, and it fails if it cannot read the registry or the plan). A skipped snapshot step cannot push a stable version under `canary`, and a package's first publish is always a release. `pnpm turbo test:all --filter=@schema-engine/scripts` covers it, a real Changesets snapshot in a temporary repository and the workflow's safety conditions.
- The `canary` job holds `id-token: write`, and that credential can publish any version of the packages under any tag, `latest` included, because npm's trusted publisher filters on the workflow file only. That `latest` moves only through the release is enforced by the scripts and by review, not by the credential, so review a pull request into `next` as you would one into `main`.
- Snapshots cannot be combined with pre mode, so the canary jobs fail while `.changeset/pre.json` is in `pre` mode. `baseBranch` in `.changeset/config.json` is `next`, the branch pull requests target, so `changeset status` and `changeset add` compare against it.

## The pre-commit hook

[`.husky/pre-commit`](./.husky/pre-commit) runs these steps in order and stops at the first failure:

| Step | Command                      | What it checks                                                                                                                           |
| ---- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `pnpm check-types:scripts`   | Type-checks the `scripts` package.                                                                                                       |
| 2    | `pnpm registry:check`        | The generated shadcn registry files match their sources.                                                                                 |
| 3    | `turbo check-types test:all` | Builds each package's dependencies, type-checks every package (the docs app included), then runs every package's unit and browser tests. |
| 4    | `pnpm lint-staged`           | Runs oxlint and Prettier on the staged files.                                                                                            |

Run the same checks yourself, in the same order:

```sh
pnpm check-types:scripts
pnpm registry:check
pnpm turbo check-types test:all
pnpm lint-staged
```

Type-checking runs in the hook, so a type error in any package or app blocks the commit. It costs about 10 seconds when turbo has the results cached (the docs app re-runs because its check builds the site) and about 40 seconds from a cold cache. To run it alone:

```sh
pnpm turbo check-types
```

Turbo builds a package (`build:lib`) and its sibling dependencies before it type-checks or tests the package, because the packages import themselves by name and that resolves to `dist`. So these commands work from a checkout with no `dist` folders, and a package's own build never runs beside its checks. To work on one package, filter turbo to it:

```sh
pnpm turbo test:all --filter=@schema-engine/forms-react
pnpm turbo check-types --filter=@schema-engine/forms-react
```

`pnpm --filter <package> test:all` skips turbo and so skips the sibling builds. It works only after `pnpm turbo build:lib` has built them.

Turbo caches `test:all` and `check-types` results. Add `--force` to run them again regardless of the cache.

Turbo runs each package's uncached `clean` before `build:lib`. It deletes `dist` until the build writes it again or Turbo restores it from cache. A dev server, Storybook or `watch:lib` in another terminal can briefly lose access to `dist` while that Turbo build runs.

`pnpm build:lib` runs the four published-entry checks once after the builds. `pnpm check:dist-types` type-checks a consumer of every typed package entry with `skipLibCheck: false` under `node16` and `bundler`, together with each package's `test/consumer/*.ts` fixture, which reads every public entry by name and every removed one under `@ts-expect-error`. `pnpm check:dist-exports` verifies export ownership and checks that the built registry entries share the same `RegistryError` class. `pnpm check:dist-bundle` bundles every public entry and the quick start with esbuild for the browser, prints each bundle's minified, gzip and brotli size, and fails when one holds a zod locale. It first measures a control that reads `z.core` and requires it to hold locales, and it fails on an empty bundle or one that holds no zod where zod is expected, so a pass means something. It also prints each of `createFormEngine`, `createFormRuntime`, `@schema-engine/forms/state-container`, `@schema-engine/forms/browser`, the React app and the Radiant apps against a budget of minified, gzip and brotli bytes, about one percent above the size measured when it was set, and fails when one is over. Raise a budget for a change that is right and say why in the change; never to fit a regression. A derivation-free app holds no derivation code: the engine, the runtime and every `radiant app:` fixture fail when their first load holds a module of `packages/forms/src/derivations`, which only a registered derivation reaches. An app that never imports `@schema-engine/forms/json-schema` holds no JSON Schema converter: the derivation-free engine and runtime, the state container, `browser` and every app fixture fail when their bundle has bytes of Zod's `to-json-schema.js` or `json-schema-processors.js`, and the bundle of that entry must hold both, so the check can see them (`test/lib/json-schema-bundle.test.ts` of the forms package states the modules of the package that write a schema). Every budget must match exactly one bundle by its label, so renaming a fixture fails the check instead of leaving a bundle unchecked, and a fixture that states the modules it must hold fails when the bundler's output graph differs, by exact absolute path. The two debugger fixtures bundle the snippet of `apps/docs/src/content/docs/forms-react/api-reference.mdx` (read from the page, not copied): in development the published debugger must be the entry of a chunk that loads on demand and its published stylesheet must be reached, and in production neither them nor their sources may be reached. The check also runs the development build of that snippet with a stub `lazy` and loader, and fails when anything imports the debugger or its stylesheet when the module loads or when `Debug` renders (only the lazy callback may), when the callback leaves one out, when the debugger is not under a `Suspense` element of the snippet, when the result does not wait for the stylesheet import (which the check holds back), or when it does not resolve `FormDebugger`. The run has a timeout, and it is no sandbox: the snippet is repository source. Sizes are JavaScript only, since a stylesheet is read as empty. The fixture that imports one default element contract guards that an app which uses one does not bundle the others. `pnpm check:dist-pure` (part of `build:lib`) reads the built entry files only, since the chunks they import are guarded by the budgets and by `runtime-bundle.test.ts` in the forms package. It fails when an entry file runs a call or `new` at load that is not marked `/* @__PURE__ */`, or any tagged template (a bundler ignores the mark on one), including a class's heritage, decorators, computed keys, static initializers and static blocks, and not counting a branch that a condition known to be falsy or truthy by its value (`0`, `''`, `null`, `void 0`, `undefined` and `NaN` unless the module declares them) rules out, the operand of a short-circuit that cannot be reached, or what an optional chain on a nullish value skips (the operands that do run are read). Whether a character after the mark ends it is asked of the pinned esbuild, since its Unicode tables are not Node's: a bundler cannot drop an unmarked call, so one such call keeps everything it reaches in every app that imports any member of the entry. A package whose build minifies loses the mark, so one that needs it is built without minifying. Read a zod member by name (`$ZodRegistry` from `zod/v4/core`, `z.clone`, `en` from `zod/v4/locales`), never through `z.core` or `z.locales`, which hold every locale. `scripts/zod-namespace-reads.test.ts` rejects such a read in the package sources, the docs snippets, the READMEs and the skills. It follows imports of every zod specifier by symbol, so `z.core`, `z['core']`, `const { core } = z` and a named import of `core` are found and a type position is not. It cannot see a namespace passed along as a value or re-exported through another module, which the bundle check covers for the built packages.

Never skip the hook with `--no-verify` or `HUSKY=0`. If it fails, the failure is real or it is a bug in the hook: fix it or file an issue.

## Storybook

`forms-react` and `forms-radiant` each have a Storybook of their fields, recipes and layouts. Run one from the repository root:

```sh
pnpm dev:react-storybook     # forms-react, http://localhost:6006
pnpm dev:radiant-storybook   # forms-radiant, http://localhost:6007
pnpm build:react-storybook
pnpm build:radiant-storybook
```

The stories double as browser tests: `pnpm turbo test:all --filter=@schema-engine/forms-react` runs the `forms-react` ones, and `pnpm turbo test:storybook --filter=@schema-engine/forms-radiant` runs the Radiant ones.

## The docs app

`apps/docs` is the documentation site, built with Ecopages, Radiant UI and MDX. [Its README](./apps/docs/README.md) lists what lives where. Start it with `pnpm dev:docs`, build it with `pnpm build:docs`, and run its end-to-end tests with `pnpm test:e2e:docs`. A few things about it are not obvious from a docs page:

- **Previews use Radiant** because the site itself is Ecopages and Radiant UI, so a Radiant form needs no extra setup there. React demos use a small Radiant-styled kit (`apps/docs/src/components/react-form-demo/`) that mirrors the `rui-*` classes, so both renderers look alike next to each other. The live demos of a recipe render its config with these kits, and the recipe's own files run in its browser tests.
- **Radiant previews get their engine on the client.** A live engine object cannot be serialized into server-rendered markup, so `apps/docs/src/lib/preview-engine-binding.ts` assigns it to every `se-form-renderer` after load and after each client-side navigation.
- **The shadcn example renders copied source.** `apps/docs/scripts/copy-registry-demo.ts` copies the registry's `input` field and `card` recipe into `apps/docs/src/generated/shadcn` with the target paths and import rewrites `shadcn add` applies, and writes the components as `.react.tsx`, the extension the docs' React integration owns. It does not run the CLI. Only the page that shows the example loads its engine and stylesheets.
- **An example is a folder** under `apps/docs/src/lib/examples/` with a page of the same name in `apps/docs/src/content/docs/examples/`. `apps/docs/test/examples.test.ts` fails an example whose page does not show every file word for word, whose files import anything but packages and each other, or that has no test.
- **Every TypeScript fence of a page is type-checked** by `apps/docs/test/docs-snippets.test.ts`. A fence with `title="name.ts"` is a file that later fences of its page can import, and a fragment that cannot compile goes in its allow-list with the reason.
- **The skill and the `llms` exports are generated** from the packages and the pages, so they are never edited in the docs app: the skill is gathered into `apps/docs/src/skills/schema-engine`, which the site serves at `/skill/` and under `/.well-known/agent-skills/`.

## The registry install check

CI also runs `pnpm registry:validate`, which checks the generated catalog and then runs `shadcn registry validate` on `registry.json` with the CLI version the install check pins.

The type check and browser tests of `registry/` run over copies of shadcn's components that change only when someone copies them again, and outside an app, so they cannot see what an app gets. [`registry-install.yml`](./.github/workflows/registry-install.yml) does: for each base (Base UI, Radix, React Aria) it creates a fresh shadcn app, adds the aggregate and the recipes, type-checks the app, and runs a Vitest browser test that fills and submits every input `$type` ([`scripts/registry-install/app-smoke.tsx`](./scripts/registry-install/app-smoke.tsx)). It runs on every pull request into `main`, whatever it changes (see below), and on a pull request into another branch that touches `registry/**`, the packages it consumes, the build and workspace files or the workflow (not their tests, stories or Markdown), installing the checkout: the registry built from your working tree, the workspace packages packed. The built items ask for the packed packages instead of `^<version>`, which npm does not have before the release, and the app gets every packed package, so this run does not check the `@schema-engine/*` dependencies an item declares: `pnpm registry:check` does, comparing the list with the imports of the item's files and the ranges with the package versions, and the `forms-react` catalog test checks that an item lists the peers of `forms`. A weekly run installs the real address and the packages on npm, which is what a user installs. GitHub starts a schedule only from the default branch (`main`). A red scheduled run notifies only whoever last edited the cron line, so look at the Actions tab, and a red run with no change in the repository means shadcn changed (the app's base components come live from shadcn). Run one base yourself:

```sh
pnpm check:registry-install -- --base radix
pnpm check:registry-install -- --base radix --source published
```

A version is offered only while its check passes: a merge into `main` publishes the packages and the registry that `shadcn add` reads, so [`registry-install-release.yml`](./.github/workflows/registry-install-release.yml) runs the three bases on every pull request into `main`, and a pull request from `next` with a red install job is not merged. The jobs are `Registry / Install (base)`, `Registry / Install (radix)` and `Registry / Install (aria)`.

It needs network and takes a few minutes. The shadcn CLI and Playwright are pinned in `SHADCN_VERSION` and `PLAYWRIGHT_VERSION` of [`scripts/registry-install.ts`](./scripts/registry-install.ts); to move one, change the constant and run the check for each base. `--dir` must be outside the checkout, because a run deletes what it wrote under it. A new input in the catalog needs a case in the smoke test, or `pnpm --filter @schema-engine/scripts test:all` fails. A failed smoke case, and a type error of a file the registry installs, always fail the run. A type error of a file shadcn installs fails it too, unless `KNOWN_TYPE_ERRORS` of that script names it with its reason; a named error that no longer occurs fails the run, so the entry is removed.

## Browser tests

- In `forms-react` and `forms-radiant`, each browser project runs at most two test files at a time, and a package's projects run one after another (`unit`, then `browser` with `browser-radix` and `browser-aria` in `forms-react`, then `storybook`), set by `browserProjectLimits` in [`scripts/vitest-browser-limits.ts`](./scripts/vitest-browser-limits.ts). `forms-react`'s `test:all` includes its storybook project; `forms-radiant`'s does not (`pnpm turbo test:storybook --filter=@schema-engine/forms-radiant` runs it). `docs` runs its files one at a time (`fileParallelism: false`) and starts after both packages finish. Turbo runs `forms-react` and `forms-radiant` in parallel, so up to four browser files can run together. A project that ran a file per core made tests time out whenever the machine was busy.
- Prefer `userEvent.fill` over `userEvent.type` when a test only needs a value in the field. `type` makes Playwright calls for every character (a keydown and a keyup), so a long string can exhaust the 15 s test timeout on a busy machine. Storybook `play` functions use Storybook's own `userEvent`, which acts inside the page and has no `fill`; this applies to the Vitest `userEvent` only. Use `type` and `keyboard` when the keystrokes are the behaviour under test.
- Do not fix a slow test by raising its timeout or adding retries; find what is slow.
