---
'@schema-engine/forms': minor
'@schema-engine/forms-react': minor
'@schema-engine/forms-radiant': minor
---

The JSON Schema export and the authoring text move off `FormEngine` into functions of the new entry `@schema-engine/forms/json-schema`, so an app that only validates and renders a form no longer bundles Zod's JSON Schema converter (the `createFormEngine` bundle is 23 percent smaller, the React app 14 percent, the Radiant app 8 percent). Call `generateFormConfigSchema`, `generateActionConfigSchema`, `generateJSONSchemaCollection`, `getFormConfigStandardSchema`, `getActionConfigStandardSchema`, `getSchemaCatalog`, `describeRecipe`, `describeViewCatalog` and `getAuthoringInstructions` from there with the engine as the first argument, and wrap a `submissionSchema(config)` whose `~standard.jsonSchema` you read in `withJsonSchema(...)`.
