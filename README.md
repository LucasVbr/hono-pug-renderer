# hono-renderers

Template engine renderers for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```js
import {Hono} from 'hono';
import {pugRenderer} from '@lucasvbr/hono-pug';

const app = new Hono();
app.use(pugRenderer('./views'));
app.get('/', (c) => c.render('index', {title: 'Home'}));
```

## Packages

Each engine has its own package, which only installs that engine. Every package exports `<engine>Renderer(viewPath, {cache, basedir})`.

| Engine | Package | npm | Folder |
|---|---|---|---|
| [Edge](https://edgejs.dev) | [`@lucasvbr/hono-edge`](https://www.npmjs.com/package/@lucasvbr/hono-edge) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-edge)](https://www.npmjs.com/package/@lucasvbr/hono-edge) | [`packages/edge`](packages/edge) |
| [EJS](https://ejs.co) | [`@lucasvbr/hono-ejs`](https://www.npmjs.com/package/@lucasvbr/hono-ejs) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-ejs)](https://www.npmjs.com/package/@lucasvbr/hono-ejs) | [`packages/ejs`](packages/ejs) |
| [Eta](https://eta.js.org) | [`@lucasvbr/hono-eta`](https://www.npmjs.com/package/@lucasvbr/hono-eta) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-eta)](https://www.npmjs.com/package/@lucasvbr/hono-eta) | [`packages/eta`](packages/eta) |
| [Handlebars](https://handlebarsjs.com) | [`@lucasvbr/hono-handlebars`](https://www.npmjs.com/package/@lucasvbr/hono-handlebars) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-handlebars)](https://www.npmjs.com/package/@lucasvbr/hono-handlebars) | [`packages/handlebars`](packages/handlebars) |
| [Liquid](https://liquidjs.com) | [`@lucasvbr/hono-liquid`](https://www.npmjs.com/package/@lucasvbr/hono-liquid) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-liquid)](https://www.npmjs.com/package/@lucasvbr/hono-liquid) | [`packages/liquid`](packages/liquid) |
| [Markdown](https://github.com/markdown-it/markdown-it) | [`@lucasvbr/hono-markdown`](https://www.npmjs.com/package/@lucasvbr/hono-markdown) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-markdown)](https://www.npmjs.com/package/@lucasvbr/hono-markdown) | [`packages/markdown`](packages/markdown) |
| [MJML](https://mjml.io) | [`@lucasvbr/hono-mjml`](https://www.npmjs.com/package/@lucasvbr/hono-mjml) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-mjml)](https://www.npmjs.com/package/@lucasvbr/hono-mjml) | [`packages/mjml`](packages/mjml) |
| [Mustache](https://mustache.github.io) | [`@lucasvbr/hono-mustache`](https://www.npmjs.com/package/@lucasvbr/hono-mustache) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-mustache)](https://www.npmjs.com/package/@lucasvbr/hono-mustache) | [`packages/mustache`](packages/mustache) |
| [Nunjucks](https://mozilla.github.io/nunjucks) | [`@lucasvbr/hono-nunjucks`](https://www.npmjs.com/package/@lucasvbr/hono-nunjucks) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-nunjucks)](https://www.npmjs.com/package/@lucasvbr/hono-nunjucks) | [`packages/nunjucks`](packages/nunjucks) |
| [Pug](https://pugjs.org) | [`@lucasvbr/hono-pug`](https://www.npmjs.com/package/@lucasvbr/hono-pug) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-pug)](https://www.npmjs.com/package/@lucasvbr/hono-pug) | [`packages/pug`](packages/pug) |
| [Tempura](https://github.com/lukeed/tempura) | [`@lucasvbr/hono-tempura`](https://www.npmjs.com/package/@lucasvbr/hono-tempura) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-tempura)](https://www.npmjs.com/package/@lucasvbr/hono-tempura) | [`packages/tempura`](packages/tempura) |
| [Twig](https://twig.symfony.com) | [`@lucasvbr/hono-twig`](https://www.npmjs.com/package/@lucasvbr/hono-twig) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-twig)](https://www.npmjs.com/package/@lucasvbr/hono-twig) | [`packages/twig`](packages/twig) |
| [Vento](https://vento.js.org) | [`@lucasvbr/hono-vento`](https://www.npmjs.com/package/@lucasvbr/hono-vento) | [![npm](https://img.shields.io/npm/v/@lucasvbr/hono-vento)](https://www.npmjs.com/package/@lucasvbr/hono-vento) | [`packages/vento`](packages/vento) |

This repository used to be `hono-pug`. The packages keep their names and their API; each one was developed in its own repository before, whose history is kept in its folder.

## Development

The repository is a [Bun workspace](https://bun.sh/docs/install/workspaces): every package lives in `packages/<engine>`.

```bash
bun install
bun run typecheck   # every package
bun run test        # every package
bun run build       # every package

cd packages/pug && bun run example   # a small site at http://localhost:3000
```

What every package shares lives at the root: the workflows, `.changeset`, `bun.lock`, the TypeScript options (`tsconfig.base.json`), the build script (`scripts/build.ts`) and the license, which the build copies into each package so that npm ships it. Each package keeps its own source, tests, example, README and CHANGELOG.

To add an engine, create `packages/<engine>` like the others, export `<engine>Renderer` from `src/index.ts`, and add it to the matrix of `.github/workflows/ci.yml` and to the table above.

The repository follows git-flow:

- `develop` is the default branch. Work happens on `feature/<name>` branches cut from `develop`, merged back through a PR.
- `main` only receives releases.
- A release goes through a `release/<version>` branch cut from `develop`, merged into `main`, then back into `develop`.
- An urgent fix goes through a `hotfix/<name>` branch cut from `main`, merged into `main`, then into `develop`.
- PRs are merged with a merge commit, never squashed: the history of the packages imported from their own repositories would be lost.

Versions and publishing are handled by [Changesets](https://github.com/changesets/changesets), for each package on its own:

1. In your feature PR, run `bun run changeset`, pick the packages you changed and their version bump, and describe the change.
2. When a release is merged into `main`, a bot opens a "Version packages" PR against `main`.
3. GitHub does not run the CI on PRs opened by the bot: close and reopen that PR to trigger it.
4. Merging the "Version packages" PR publishes the new versions to npm and creates one GitHub release per package, tagged `<package>@<version>`, such as `@lucasvbr/hono-ejs@0.1.1`. Then merge `main` back into `develop`.

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
