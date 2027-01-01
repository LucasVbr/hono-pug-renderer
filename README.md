# Pug Renderer Middleware for Hono

# Description

This is a middleware for the Hono framework that allows you to render Pug
templates. It provides a simple way to integrate Pug rendering into your Hono
applications.

# Installation

To install the middleware, you can use npm or yarn:

```bash
npm install @lucasvbr/hono-pug
```

or

```bash
yarn add @lucasvbr/hono-pug
```

or

```bash
pnpm add @lucasvbr/hono-pug
```

or

```bash
bun add @lucasvbr/hono-pug
```

# Usage

## Basic Example

```javascript
import {Hono} from 'hono';
import {pugRenderer} from '@lucasvbr/hono-pug';
import path from 'node:path';

const app = new Hono();

app.use('*', pugRenderer(path.join(import.meta.dirname, 'views')));

app.get('/', (c) => {
  return c.render('index');
});

export default app;
```

## Variables

Pass variables to the template with the second argument of `c.render()`:

```javascript
app.get('/', (c) => {
  return c.render('index', {
    title: 'My Page',
    message: 'Hello, world!'
  });
});
```

## Options

```javascript
app.use('*', pugRenderer('./views', {cache: true}));
```

| Option    | Default                                      | Description                                                       |
|-----------|----------------------------------------------|-------------------------------------------------------------------|
| `cache`   | `true` when `NODE_ENV` is `production`       | Keep compiled templates in memory                                 |
| `basedir` | the views directory                          | Root of absolute includes, such as `include /partials/header`     |

# See also

[`@lucasvbr/hono-ejs`](https://github.com/LucasVbr/hono-ejs) and [`@lucasvbr/hono-eta`](https://github.com/LucasVbr/hono-eta) do the same for EJS and Eta.

# Development

```bash
bun install
bun run typecheck
bun test
```

The repository follows git-flow:

- `develop` is the default branch. Work happens on `feature/<name>` branches cut from `develop`, merged back through a PR.
- `main` only receives releases.
- A release goes through a `release/<version>` branch cut from `develop`, merged into `main`, then back into `develop`.
- An urgent fix goes through a `hotfix/<name>` branch cut from `main`, merged into `main`, then into `develop`.

Versions and publishing are handled by [Changesets](https://github.com/changesets/changesets):

1. In your feature PR, run `bun run changeset` to describe the change and pick the version bump.
2. When a release is merged into `main`, a bot opens a "Version packages" PR against `main`.
3. GitHub does not run the CI on PRs opened by the bot: close and reopen that PR to trigger it.
4. Merging the "Version packages" PR publishes the package to npm and creates the GitHub release. Then merge `main` back into `develop`.

# Author

[@LucasVbr](https://github.com/LucasVbr)

# License

MIT

