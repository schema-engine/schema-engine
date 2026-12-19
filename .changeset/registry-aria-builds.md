---
'@schema-engine/forms-react': patch
---

The React Aria port of the shadcn registry (`schema-form-aria` and its recipes) now builds in a shadcn app on the React Aria base: buttons take `isDisabled` and `onPress`, the date, date range and phone country popovers use shadcn's `PopoverTrigger` and `Popover`, the date pickers use its calendar of `@internationalized/date` values (an optional date or range has a Clear button), and the select, radio, slider and switch fields pass only props their components have. An invalid date, range or drop zone marks itself with `data-invalid`, since React Aria's `Button` drops `aria-invalid`. Re-add the aria items you use; `shadcn add` deletes nothing, so delete `components/ui/schema-engine/components/calendar.tsx` and `popover-button.tsx` from an existing React Aria install (both fail the type check), and `react-day-picker` can be removed.
Check: that `components/ui/schema-engine/components/calendar.tsx` and `popover-button.tsx` are gone from your React Aria app, and that `tsc --noEmit` passes.
