---
'@schema-engine/forms-react': minor
---

`useFormField` returns `focusProps` (`{ onFocus, onBlur }`), which reports one focus and one blur per visit to a field, so blur validation, `touched` and the `field_focus` and `field_commit` actions follow the user leaving the field and not focus moving inside it. Spread it once per field, on the element that holds the field's controls (the control itself when there is only one), never nested inside another field's.

These are no longer a blur: a move between two controls of the field, a move into a popup the field renders in a portal (a select's list, a date picker), a press of the label of one of the field's controls, and a window or tab focus loss (tabbing away and back is one visit). A label bound to no control that takes focus, such as a group's, is still a leave when pressed. A field that unmounts while the user is in it is left, whether or not its widget forwards `fieldProps.ref`; a row that code removes or a reset ends the visit with no blur. The focus the form moves itself (`setFocus`, the first error after a failed submit, a row just added) reaches the actions as `source: 'program'`.

Before, the shadcn registry widgets wired `onBlur` to inner elements, so a required checkbox group under `validationMode: 'onBlur'` showed "required" as the user tabbed from its first box to its second, a select showed it as its list opened, and the drop zone was never touched. They now spread `focusProps` on the field's root, and `FieldGroup` takes a `focusProps` prop for it. Re-run `shadcn add` to update the copied widgets.

Breaking: `fieldProps.onBlur` (uncontrolled) and the `onBlur` that `{ controlled: true }` returned are removed, since the handler's place is the field's root and not a control. `focusProps` replaces them: spread it once per field, on the element that holds all of the field's controls. A field of one control takes it on that control; a group of several inputs (radios, checkboxes, the inputs of a range) takes it on the group element, not on each input, or a move from one input to the next is a blur. Spread on one part of the field only, it reports a leave when focus moves to another part; left off, the field reports no visit of its own. To run your own code on a visit, pass `useFormField(config, { onFocus, onBlur })`: each is called once per visit.

Before:

```tsx
const { defaultValue, fieldProps } = useFormField(config);
return <input {...fieldProps} defaultValue={fieldText(defaultValue)} />;
```

```tsx
const { value, onChange, onBlur } = useFormField(config, { controlled: true });
return <Rating value={value} onChange={onChange} onBlur={onBlur} />;
```

After:

```tsx
const { defaultValue, fieldProps, focusProps } = useFormField(config);
return <input {...fieldProps} {...focusProps} defaultValue={fieldText(defaultValue)} />;
```

```tsx
const { value, onChange, focusProps } = useFormField(config, { controlled: true });
return (
	<div {...focusProps}>
		<Rating value={value} onChange={onChange} />
	</div>
);
```

A group of several inputs, before (each radio took `fieldProps.onBlur`, so tabbing between them was a blur):

```tsx
const { defaultValue, fieldProps } = useFormField(config);
return (
	<div role="radiogroup" aria-label={config.label}>
		{config.options.map(({ value }) => (
			<input
				key={value}
				type="radio"
				value={value}
				{...fieldProps}
				id={`${config.id}-${value}`}
				defaultChecked={defaultValue === value}
			/>
		))}
	</div>
);
```

After (one `focusProps` on the group; the radios keep `fieldProps`):

```tsx
const { defaultValue, fieldProps, focusProps } = useFormField(config);
return (
	<div role="radiogroup" aria-label={config.label} {...focusProps}>
		{config.options.map(({ value }) => (
			<input
				key={value}
				type="radio"
				value={value}
				{...fieldProps}
				id={`${config.id}-${value}`}
				defaultChecked={defaultValue === value}
			/>
		))}
	</div>
);
```
