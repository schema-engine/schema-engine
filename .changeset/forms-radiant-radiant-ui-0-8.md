---
'@schema-engine/forms-radiant': minor
---

The package needs `@ecopages/radiant-ui` 0.8.2 or later: its peer range rises from `>=0.6.2` to `>=0.8.2`, and those for `@ecopages/radiant`, `@ecopages/jsx` and `@ecopages/signals` from `>=0.12.0` to `>=0.15.1`.

The name and the disabled state of a field live on its control, as Radiant UI 0.8 reads them. `FormField` and `FormFieldElement` lose `name` and `disabled`: the field finds its control, registers it with the form under the control's `name`, and writes nothing onto it except the `disabled` attribute, when a `disable` or `enable` constraint or a disabled container around the field changes it. A custom control follows its `disabled` attribute. A custom element does not need the field to name it, but it must carry its own `name`: a control with no name is not registered with the form, and Radiant UI warns about it once in development. A custom control reflects its `name` property to the attribute, so renaming it moves its registration at once.

```diff
  render: (config) => (
-   <FormField name={config.name} disabled={config.disabled}>
+   <FormField>
      <RuiLabel>{config.label}</RuiLabel>
-     <RuiInput />
+     <RuiInput name={config.name} disabled={config.disabled} />
      <RuiFieldError />
    </FormField>
  ),
```

Inside the new `FieldGroup` too, the control takes `name` and `disabled` from the config, as every built-in element does. Select `se-field[name="..."]` by its control (`[name="..."]`) in your own tests and styles.

`registerFieldControl` loses its `submission` option, because the field no longer names anything: delete `submission: 'none'`, `'host'` or `'native'` from a custom control's registration.

```diff
  registerFieldControl('x-tone', {
    read: (host) => host.value,
    write: (host, value) => { host.value = String(value); },
-   submission: 'host',
  });
```

A form-associated control submits itself under its `name`. Also changed by Radiant UI 0.8: the number element is a native `input type="number"`, so its `input` and `change` events come from the inner input, and Select and Combobox are form-associated. Radiant UI's own release notes list the rest, including that its themes follow the system color scheme unless you set `color-scheme` or `.light` on an ancestor.
