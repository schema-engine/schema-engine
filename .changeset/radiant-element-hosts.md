---
'@schema-engine/forms-radiant': minor
---

Breaking: a constrained or bound element now has one host with no box, so `se-constraint`, `.se-form-constraint` and `se-bound` are replaced by `se-element` and `se-live-element`, `data-se-constraint-field` by `data-se-element-path`, `data-se-bound-id` by `data-se-element-id` and `data-se-bound-overlay` by `data-se-element-overlay`; search your CSS, tests and scripts for `se-constraint`, `se-form-constraint`, `se-bound`, `data-se-constraint` and `data-se-bound`. A custom element whose `render` ignores `config.grid` is no longer placed by a wrapper when it is constrained.
