# react-webcam

[한국어](./README.ko.md)

Monorepo for `@cp949/react-webcam`, a React 18/19 webcam component package,
plus a Next.js demo app used to exercise the public API in real browser flows.

## Overview

This repository has two main parts.

- `packages/react-webcam`: the published package. It exports the `Webcam`
  component, the `WebcamHandle` ref contract, media-device utilities, and
  public TypeScript types.
- `apps/demo`: a Next.js demo app that shows the package in realistic UI
  examples such as controlled state, device selection, and pause/resume.

## Recommended Environment

- Node.js 24.18.0+
- pnpm 12.4.1 (pinned by `packageManager`; use Corepack)

## Install The Published Package

```bash
npm install @cp949/react-webcam
```

The package usage guide lives in
[`packages/react-webcam/README.md`](./packages/react-webcam/README.md).

## Demo Guide

`apps/demo` is the fastest way to see how the package behaves in a real app.
Run:

```bash
pnpm --filter demo dev
```

The demo currently includes these sections:

- `Basic Usage`
- `Common Controls`
- `Labels / Localization`
- `Controlled State`
- `Device Selection`
- `Pause / Resume`
- `Ref Handle`
- `State Inspector`
- `Recipes`

Useful source entry points:

- [`apps/demo/components/sections/BasicUsageSection.tsx`](./apps/demo/components/sections/BasicUsageSection.tsx)
- [`apps/demo/components/sections/ControlledStateSection.tsx`](./apps/demo/components/sections/ControlledStateSection.tsx)
- [`apps/demo/components/sections/DeviceSelectionSection.tsx`](./apps/demo/components/sections/DeviceSelectionSection.tsx)
- [`apps/demo/components/sections/PauseResumeSection.tsx`](./apps/demo/components/sections/PauseResumeSection.tsx)
- [`apps/demo/components/sections/RefHandleSection.tsx`](./apps/demo/components/sections/RefHandleSection.tsx)

## Quick Start

Install dependencies:

```bash
pnpm install
```

Common commands:

```bash
pnpm dev
pnpm build
pnpm release-it
pnpm lint
pnpm lint:fix
pnpm format
pnpm check-types
pnpm test
pnpm test:chrome83
pnpm readme:package
pnpm readme:package:check
```

`pnpm release-it` runs the package release workflow from the repository root.
It requires a clean `main` or `dev` branch and performs versioning, tagging, and pushing.
The pushed `v*` tag triggers `.github/workflows/release.yml`, which publishes to npm
with trusted publishing (OIDC) and provenance. Local `npm publish` is blocked.
See the [release procedure](./CLAUDE.md#릴리스-절차) (Korean).

`pnpm lint` and `pnpm lint:fix` run oxlint with the root `.oxlintrc.json`.
`pnpm format` runs oxfmt with the root `.oxfmtrc.json` and rewrites files.
`pnpm format:check` runs the same check without rewriting files.
These commands cover `apps/demo` and `packages/react-webcam`, whose package scripts
define the corresponding tasks; they do not cover every file in the repository.

`pnpm test:chrome83` must run inside the `docker/chrome83` container.
See `CLAUDE.md` for the full steps.

## Workspace Layout

```text
.
├── apps/
│   └── demo/                  Next.js demo app
├── docker/
│   └── chrome83/              Chrome 83 floor validation container
├── docs/
│   └── adr/                   Architecture decision records
├── e2e/
│   └── chrome83-floor/        Chrome 83 Playwright smoke tests
├── fixtures/
│   └── chrome75-react-consumer/  Chrome 75 consumer fixture
├── packages/
│   ├── react-webcam/          Published npm package
│   └── typescript-config/     Shared tsconfig package
├── scripts/                   Repository scripts
├── README.md
├── README.ko.md
└── package.json
```

The workspace is wired with `pnpm-workspace.yaml` and `turbo.json`.

## Related Docs

- English package guide:
  [`packages/react-webcam/README.md`](./packages/react-webcam/README.md)
- Korean package guide:
  [`packages/react-webcam/README.ko.md`](./packages/react-webcam/README.ko.md)
- Korean repository guide:
  [`README.ko.md`](./README.ko.md)

## Notes

- This repository keeps repository-level docs and published package docs
  separate.
- Package README files in `packages/react-webcam` are generated from
  `packages/react-webcam/pkg-docs/README.en.md` and
  `packages/react-webcam/pkg-docs/README.ko.md`.
