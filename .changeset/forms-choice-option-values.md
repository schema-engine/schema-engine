---
'@schema-engine/forms': minor
---

The options of every choice element (`select`, `radio`, `checkbox-group`, `combobox`) come from one shared schema, `ChoiceOptionsSchema`, a list of `ChoiceOptionSchema`, both exported from `@schema-engine/forms/default-elements` for a custom choice element to reuse. `SelectOptionSchema`, `RadioOptionSchema`, `CheckboxGroupOptionSchema` and `ComboboxOptionSchema` are now that one schema.

It refuses an option whose `value` is `''`, with the issue `forms/empty-option-value` (`{}`) at the `value`, and an option whose `value`, compared as text, repeats an earlier option's, with `forms/duplicate-option-value` (`{ value }`) at the later option's `value`. A control keys its options by their value as text, so a repeat broke selection and an empty value could never show as chosen.

Breaking: a config with such an option no longer validates. Before, both were accepted:

```json
{
	"$type": "select",
	"name": "size",
	"options": [
		{ "value": "", "label": "Pick one" },
		{ "value": 1, "label": "S" },
		{ "value": "1", "label": "Small" }
	]
}
```

After, `validateForm` refuses it at `options[0].value` (`forms/empty-option-value`) and at `options[2].value` (`forms/duplicate-option-value`, `{ value: "1" }`). Leave the placeholder to `placeholder` and give each option its own value.
