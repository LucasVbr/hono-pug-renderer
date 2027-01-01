# hono-ejs

[EJS](https://ejs.co) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-ejs
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {ejsRenderer} from '@lucasvbr/hono-ejs';

const app = new Hono();

app.use(ejsRenderer('./views'));

app.get('/', (c) => c.render('layout', {page: 'home', title: 'Home', items: ['One', 'Two']}));

export default app;
```

```html
<!-- views/layout.ejs -->
<!DOCTYPE html>
<html lang="en">
  <head>
    <title><%= title %></title>
  </head>
  <body>
    <%- include(`/pages/${page}`) %>
  </body>
</html>
```

```html
<!-- views/pages/home.ejs -->
<ul>
  <% for (const item of items) { %>
    <li><%= item %></li>
  <% } %>
</ul>
```

- `c.render('users/show')` renders `views/users/show.ejs`.
- `<%= %>` escapes HTML and `<%- %>` does not: only use `<%- %>` with content you trust.
- EJS throws an error when a variable is missing. Use `locals.title` instead of `title` for an optional one.
- EJS has no layouts: render a layout that includes the page, as above. The included page sees the same variables as the layout.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(ejsRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates in memory |
| `basedir` | the views folder | Root of absolute includes, such as `include('/partials/header')` |

## Supported runtimes

It works on Node.js and Bun. It does not work on Cloudflare Workers: templates are read from the disk and compiled at runtime, which Workers do not allow.

## See also

[`@lucasvbr/hono-pug`](https://github.com/LucasVbr/hono-pug) does the same for Pug.

## Development

```bash
bun install
bun run typecheck
bun test
bun run example   # a small site at http://localhost:3000, from example/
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

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT

