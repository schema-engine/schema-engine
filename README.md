# Schema Engine

> **Declarative interfaces, extended with your own components and actions.**

Schema Engine is a common language for describing an interface or a process as data. You register the pieces it is made of, describe a screen or a workflow as a JSON document that names those pieces, and let a renderer draw it or an engine run it. The document can be written by hand, stored, or built on a server and sent to a client, and it stays the same data everywhere.

Start with the [documentation](https://schema-engine.com/docs/schema-engine/introduction) or run the [quick start](https://schema-engine.com/docs/schema-engine/quick-start).

---

## Why Schema Engine?

Schema Engine comes from years of building forms, and from seeing most of the ways to build them. Complex forms are hard to represent: fields that depend on other fields, steps that depend on earlier answers, checks that call a server, work that runs after a submit. After a lot of trial and error the result was a structure that holds them, and Schema Engine is that structure.

Two things mattered from the start. The person who builds with it owns the result: their inputs, their decorative elements, their design system. And it does not bend to a library or a framework. Schema Engine is not a component kit. It is a small set of rules, a common ground that anyone can use to describe their own interface and their own way of working, and that every renderer reads the same way.

**Forms** is the first domain, and the core is not limited to it. Schema Engine is not a standard. It uses [Standard Schema](https://standardschema.dev/) at the registration boundary, so a registration can be validated with Zod, Valibot, Effect Schema or a schema you write. [ABOUT.md](./ABOUT.md) describes the project's layers and how to talk about it.

---

## Core concepts

Four ideas carry everything else.

| Idea                     | What it is                                                                                                                                                                        | Read                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **Registry**             | A collection of registrations that follow the same rules. A registration has a `$type`, a schema for its configuration and metadata. A document names registrations by `$type`.   | [Registry](https://schema-engine.com/docs/registry/overview)                              |
| **Actions**              | Registered behaviour. An action entry in a document is data: its `$type`, its arguments and the triggers it answers. Entries run in order and a nested list runs in parallel.     | [Actions](https://schema-engine.com/docs/actions/overview)                                |
| **Serialized documents** | A document holds only JSON, so a server can send an interface to a client and a client can check it, at the boundary, against the schemas of its registrations.                   | [Serialized documents](https://schema-engine.com/docs/schema-engine/serialized-documents) |
| **Rendering from data**  | A renderer draws a validated document with the registrations of its domain's engine. The rules for resolving, validating and dispatching live in the engine, not in the renderer. | [Core concepts](https://schema-engine.com/docs/schema-engine/core-concepts)               |

A workflow is a JSON array of action entries. `parseActions` checks each entry against its registration, and only what it returns can be dispatched:

```json
[
	{ "id": "reserve", "$type": "reserveStock", "sku": "tee-black-m", "quantity": 2 },
	[
		{ "id": "charge", "$type": "chargeCard", "amount": 120 },
		{ "id": "warehouse", "$type": "notifyWarehouse" }
	],
	{ "id": "receipt", "$type": "sendReceipt" }
]
```

The inner array is a group: its entries run together. A failure with `shouldContinue: false` cancels the rest of the group and stops the entries after it. [A checkout workflow](https://schema-engine.com/docs/examples/checkout-workflow) runs this one.

A form is a document too. Constraints are data: this field shows only when `country` is `US`.

```json
{
	"$type": "select",
	"id": "state",
	"name": "state",
	"label": "State",
	"options": [{ "label": "California", "value": "CA" }],
	"constraints": [{ "field": "country", "operator": "equals", "value": "US", "$type": "show" }]
}
```

---

## System architecture

The monorepo has a core that knows no domain, the forms domain built on it, and two renderers.

```mermaid
graph TD
    subgraph Core ["Core"]
        Registry["@schema-engine/registry<br/>(registrations and registries)"]
        Actions["@schema-engine/actions<br/>(sequences, groups, triggers)"]
        Layout["@schema-engine/layout<br/>(grid, appearance, themes)"]
    end

    subgraph Domain ["Domain"]
        Forms["@schema-engine/forms<br/>(elements, rules, form state)"]
    end

    subgraph Renderers ["Renderers"]
        React["@schema-engine/forms-react"]
        Radiant["@schema-engine/forms-radiant"]
    end

    Registry --> Actions
    Registry --> Layout
    Registry --> Forms
    Actions --> Forms
    Layout --> Forms
    Forms --> React
    Forms --> Radiant
```

---

## Packages

| Package                                                                                   | What it is                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **[@schema-engine/registry](https://schema-engine.com/docs/registry/overview)**           | The registration contract and the registries that hold registrations by `$type`, with an optional YAML reader that reports errors by line and column.                         |
| **[@schema-engine/actions](https://schema-engine.com/docs/actions/overview)**             | Registered behaviour that runs in sequences and parallel groups, answers triggers and cancels cooperatively. `parseActions` checks a workflow before it runs.                 |
| **[@schema-engine/layout](https://schema-engine.com/docs/layout/overview)**               | A grid with named placement and drawn areas, named appearance axes, and one compiled theme and stylesheet. It does not depend on forms.                                       |
| **[@schema-engine/forms](https://schema-engine.com/docs/forms/overview)**                 | The forms domain: elements, validation rules, constraints, steps, the form state and the submit lifecycle, with no renderer.                                                  |
| **[@schema-engine/forms-react](https://schema-engine.com/docs/forms-react/overview)**     | Renders a form with React. The form state hooks and primitives are for widgets you write, and ready-made fields are an optional shadcn registry.                              |
| **[@schema-engine/forms-radiant](https://schema-engine.com/docs/forms-radiant/overview)** | Renders a form with Radiant. The elements and the view recipes ship in the package, and the widgets can load on demand, a field staying unavailable until its widget arrives. |

---

## Quick start

Each section of the docs starts with its installation and a quick start that runs:

- [Schema Engine](https://schema-engine.com/docs/schema-engine/quick-start): a registry and a JSON workflow, with no UI.
- [Forms](https://schema-engine.com/docs/forms/getting-started): a form checked and rendered.
- [Forms React](https://schema-engine.com/docs/forms-react/getting-started): a form with widgets of your own.
- [Forms Radiant](https://schema-engine.com/docs/forms-radiant/getting-started): a form with the Radiant elements.

To try unreleased work, install a canary (`pnpm add @schema-engine/forms@canary`). Canaries are published on demand with `gh workflow run release.yml --ref next`, not on every merge. See [CONTRIBUTING.md](./CONTRIBUTING.md#canary-builds).

---

## Documentation

The [documentation](https://schema-engine.com/docs/schema-engine/introduction) reads in this order:

- **[Introduction](https://schema-engine.com/docs/schema-engine/introduction)** and **[Core concepts](https://schema-engine.com/docs/schema-engine/core-concepts)**
- **[Registry](https://schema-engine.com/docs/registry/overview)** and **[Actions](https://schema-engine.com/docs/actions/overview)**
- **[Forms](https://schema-engine.com/docs/forms/overview)**, **[Forms React](https://schema-engine.com/docs/forms-react/overview)** and **[Forms Radiant](https://schema-engine.com/docs/forms-radiant/overview)**
- **[Layout](https://schema-engine.com/docs/layout/overview)**: grid, appearance axes and theming
- **[Examples](https://schema-engine.com/docs/examples/overview)**: tested examples with the files to copy
- **[Renderer authors](https://schema-engine.com/docs/renderer-authors/write-a-renderer)**: the form runtime, state container and native validity, for a renderer of your own
- **[shadcn registry sources](./registry/README.md)**: the optional React fields and recipes for Forms React, including the fixed-width masked input
- **[Contributing](./CONTRIBUTING.md)**: the pre-commit hook and how to run its checks locally

---

## License

MIT © Schema Engine Contributors
