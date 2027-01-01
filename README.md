# hono-renderers

Template engine renderers for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

Each engine has its own package, which only installs that engine:

| Package | Engine | npm |
|---|---|---|
| [`@lucasvbr/hono-pug`](packages/pug) | [Pug](https://pugjs.org) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-pug)](https://www.npmjs.com/package/@lucasvbr/hono-pug) |
| [`@lucasvbr/hono-ejs`](packages/ejs) | [EJS](https://ejs.co) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-ejs)](https://www.npmjs.com/package/@lucasvbr/hono-ejs) |

This repository used to be `hono-pug`. The packages keep their names and their API.

## Development

The repository is a [Bun workspace](https://bun.sh/docs/install/workspaces): every package lives in `packages/<engine>`.

```bash
bun install
bun run typecheck   # every package
bun run test        # every package
bun run build       # every package

cd packages/pug && bun run example   # a small site at http://localhost:3000
```

The repository follows git-flow:

- `develop` is the default branch. Work happens on `feature/<name>` branches cut from `develop`, merged back through a PR.
- `main` only receives releases.
- A release goes through a `release/<version>` branch cut from `develop`, merged into `main`, then back into `develop`.
- An urgent fix goes through a `hotfix/<name>` branch cut from `main`, merged into `main`, then into `develop`.
- PRs are merged with a merge commit, never squashed: the history of `packages/ejs`, imported from [hono-ejs](https://github.com/LucasVbr/hono-ejs), would be lost.

Versions and publishing are handled by [Changesets](https://github.com/changesets/changesets), for each package on its own:

1. In your feature PR, run `bun run changeset`, pick the packages you changed and their version bump, and describe the change.
2. When a release is merged into `main`, a bot opens a "Version packages" PR against `main`.
3. GitHub does not run the CI on PRs opened by the bot: close and reopen that PR to trigger it.
4. Merging the "Version packages" PR publishes the new versions to npm and creates one GitHub release per package, tagged `<package>@<version>`, such as `@lucasvbr/hono-ejs@0.1.1`. Then merge `main` back into `develop`.

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
