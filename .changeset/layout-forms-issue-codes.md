---
'@schema-engine/layout': minor
'@schema-engine/forms': minor
---

Every issue `validateForm` and `safeValidateForm` return now has a stable `code` and its offending data as `params`.

Layout's checks return a `LayoutIssue` with a `layout/` code: the grid placement and areas checks (`subgridPlacementIssue`, `spanPlacementIssue`, `gridSpanIssues`, `gridTracksIssues`, `areaTemplateIssues`, `areaClaimIssues`), `checkAppearance`, `resolveRecipeView` and a recipe's view schema. `LayoutIssueParams` types the `params` of each code, `LayoutIssueCode` is the union of the codes, and `LayoutIssue` narrows `params` by `code`. A grid line number of 0 is a Zod `custom` issue whose `params.code` is `layout/grid-line-zero`. `unknownViewKeyMessage` is replaced by `unknownViewKeyIssue`, which returns the whole issue.

Forms keeps a layout issue's code and params when it lays the issue under the form, and gives its own grid checks a `forms/grid-...` or `forms/subgrid-...` code. Forms' own schema refinements have a `forms/` code instead of Zod's `custom`: `style` (`forms/style-key`, `forms/style-value`), `htmlAttributes` (`forms/html-attributes`), a masked input's `mask` and `definitions` (`forms/mask-pattern`, `forms/mask-definition`, with a `reason`), an async rule's `extraPayload` (`forms/extra-payload-key`) and a rule's `pattern` (`forms/invalid-pattern`). A schema that fails without an issue gives `forms/schema-failed`. The English messages are unchanged. The codes and their params are listed on Forms > Engine.
