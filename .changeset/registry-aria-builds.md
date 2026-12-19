---
'@schema-engine/forms-react': patch
---

The React Aria port of the shadcn registry (`schema-form-aria` and its recipes) now builds in a shadcn app on the React Aria base: buttons take `isDisabled` and `onPress`, the date, date range and phone country popovers use shadcn's `PopoverTrigger` and `Popover`, the date pickers use its calendar of `@internationalized/date` values, and the select, radio, slider and switch fields pass only props their components have. It no longer installs the `react-day-picker` calendar. Re-add the aria items you use (the date picker primitive, `schema-engine-form-date-picker-primitive-aria`, installs `@internationalized/date`).
