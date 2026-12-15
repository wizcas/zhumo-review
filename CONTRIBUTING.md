# Contributing to Zhumo Review

Thanks for taking the time to contribute.

## Before you start

- For a bug, open an issue with a minimal reproduction (a `question.mdx` or a
  `scorecard.json` that triggers it is ideal).
- For a feature, open an issue first. Zhumo Review is deliberately small; a feature
  that turns it into an ATS will be declined.
- For a typo or a broken link, just send the PR.

## Development setup

```bash
git clone git@github.com:wizcas/zhumo-review.git
cd zhumo-review
pnpm install
pnpm dev          # examples/demo, talking to the workspace package
```

Useful commands:

```bash
pnpm typecheck    # tsc --noEmit across the workspace
pnpm lint         # ESLint across the workspace
pnpm format:check # Prettier check
pnpm test         # vitest in packages/kit and packages/create
pnpm build        # bundles both packages into dist/
pnpm verify       # everything CI runs: typecheck, lint, format, tests, build, pack and CLI e2e
```

## Project layout

```
packages/kit/
├─ app/       React app served by `zhumo dev` (Vite root)
├─ shared/    types and pure helpers used by both app and node
├─ src/       CLI, Vite plugin, records store, export renderer
└─ templates/ Handlebars templates for the Markdown / HTML export
examples/demo/  a consumer project used for development
```

## Rules of the codebase

1. **Types are the contract.** `packages/kit/shared/types.ts` is the single
   source of truth; the zod schema in `src/schema.ts` must stay in sync.
2. **No filesystem writes outside `records/`.** The tool owns exactly two
   directories in the consumer project: `questions/` (read) and `records/`
   (read/write).
3. **Keep the bundle boring.** No state library, no router library, no UI kit.
   The app is a handful of components and a hash router.
4. **Colour means something.** The palette is documented in `NOTICE.md`; a new
   colour must map to a semantic state (accent, amber, gray, red).
5. **Every write is a rename-safe operation.** If you touch the records path
   logic, run the tests in `src/server/records.test.ts`.

## Commit messages

Conventional commits are required, including direct commits to `main`:

```
feat(records): rename file when the candidate changes
fix(mdx): keep fenced code blocks out of the TOC
docs: explain how band coverage is validated
```

Use `!` or a `BREAKING CHANGE:` footer for breaking changes. PR titles are
checked by CI, and squash merging uses the PR title as the commit message.

| Commit type | Release effect |
|---|---|
| `feat` | minor |
| `fix`, `perf` | patch |
| breaking change (`!` / `BREAKING CHANGE:`) | major (minor while below `1.0.0`) |
| `docs`, `chore`, `refactor`, `test`, `ci`, `build` | no version bump |

## Pull requests

- Keep the diff focused.
- Add or update a test when you touch `shared/` or `src/server/`.
- Run `pnpm typecheck && pnpm test` before opening the PR.
- Do not edit versions or `CHANGELOG.md` by hand; release automation does it.

## Releases

Releases are driven by [Release Please](https://github.com/googleapis/release-please)
and a human-reviewed release PR.

1. Pushing or merging conventional commits to `main` runs
   `.github/workflows/release.yml`.
2. Release Please creates or updates a single release PR containing the next
   version, the updated `package.json` files (root, `packages/kit` and
   `packages/create`) and the new `CHANGELOG.md` entries.
3. A maintainer reviews the release PR and merges it when ready. Merging creates
   the `vX.Y.Z` tag and GitHub Release.
4. Publishing the GitHub Release triggers `.github/workflows/publish.yml`, which
   verifies the tag matches all package versions, runs typecheck/test/build and
   publishes `zhumo-review` and `create-zhumo-review` to npm via OIDC trusted publishing.

Both npm packages always share the same version. `create-zhumo-review` reads its own
`package.json` version to scaffold the matching `zhumo-review` dependency range.

Repository setup required once:

- Create a GitHub App with `contents: write`, `pull-requests: write` and
  `issues: write`, install it on this repository, and add the App ID as an
  Actions variable `RELEASE_APP_ID` and its private key as an Actions secret
  `RELEASE_APP_PRIVATE_KEY`. The workflow mints a short-lived installation
  token so the release PR triggers CI and the GitHub Release triggers the
  publish workflow.
- In npm package settings for `zhumo-review` and `create-zhumo-review`, configure a
  Trusted Publisher pointing at this repository and workflow filename
  `publish.yml` (GitHub-hosted runners only; npm CLI >= 11.5.1, Node >= 22.14).
- Bootstrap: npm trusted publishing requires the package to exist first. Publish
  the initial version manually (or once with a temporary `NPM_TOKEN`), then add
  the Trusted Publisher and remove any long-lived tokens. The first release runs
  after that are fully tokenless and include provenance automatically.
- If a publish partially fails, rerun the `Publish` workflow via
  `workflow_dispatch` with the same tag; already-published versions are skipped.

## Code of conduct

By participating you agree to the [Code of Conduct](./CODE_OF_CONDUCT.md).
