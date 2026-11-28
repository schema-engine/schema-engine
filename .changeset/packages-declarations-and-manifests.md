---
'@schema-engine/registry': patch
'@schema-engine/actions': patch
'@schema-engine/layout': patch
'@schema-engine/forms': patch
'@schema-engine/forms-react': patch
'@schema-engine/forms-radiant': patch
---

The published packages resolve under `node16` and `nodenext` module resolution, and declare what they are.

- The declaration files write their relative imports with an extension (`./types.js`), so a consumer on `node16` or `nodenext` finds the exports of `@schema-engine/actions`, `forms`, `forms-react`, `layout` and `forms-radiant`, where the entry resolved to no exports. `@schema-engine/forms-radiant` no longer writes `export * from './recipes/index.d.ts'`, which was an error (TS2846) for a project with `skipLibCheck: false`.
- Upgrade every Schema Engine package you use to 0.6 together: the six share one version, and a 0.6 package does not work with a 0.5 one.
- `@schema-engine/actions` has an `exports` map (`.` and `./package.json`) with only the `import` condition, as the other packages had in 0.5, so `require('@schema-engine/actions')` throws `ERR_PACKAGE_PATH_NOT_EXPORTED`. The packages are ESM: from CommonJS, load them with `import()`. `@schema-engine/registry` exports `./package.json`.
- No package declares an `engines` field. 0.5 declared `node: ^24.22.0 || >=26.0.0`.
- `@schema-engine/forms-radiant` no longer lists `@schema-engine/actions` as a dependency, which nothing imported.
