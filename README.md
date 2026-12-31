# hono-eta

[Eta](https://eta.js.org) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-eta
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {etaRenderer} from '@lucasvbr/hono-eta';

const app = new Hono();

app.use(etaRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```html
<!-- views/home.eta -->
<% layout('/layout') %>
<ul>
  <% for (const item of it.items) { %>
    <li><%= item %></li>
  <% } %>
</ul>
```

```html
<!-- views/layout.eta -->
<!DOCTYPE html>
<html lang="en">
  <head>
    <title><%= it.title %></title>
  </head>
  <body>
    <%~ it.body %>
  </body>
</html>
```

- `c.render('users/show')` renders `views/users/show.eta`.
- Variables are read from `it`: `c.render('home', {title})` gives `it.title`.
- `<%= %>` escapes HTML and `<%~ %>` does not: only use `<%~ %>` with content you trust.
- A missing variable prints `undefined`. Use `<%= it.title ?? '' %>` for an optional one.
- A page picks its layout with `<% layout('/layout') %>`, and the layout prints the page with `<%~ it.body %>`. Includes, such as `<%~ include('/partials/header') %>`, see the same variables as the page.
- Errors name the file and the line, including in includes and layouts.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(etaRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates in memory |
| `basedir` | the views folder | Root of absolute includes and layouts, such as `include('/partials/header')` |

Eta refuses to include a file outside `basedir`: if you set it, keep your views inside it.

## Supported runtimes

It works on Node.js 20 or later and Bun. It does not work on Cloudflare Workers: templates are read from the disk and compiled at runtime, which Workers do not allow.

## See also

[`@lucasvbr/hono-pug`](https://github.com/LucasVbr/hono-pug) and [`@lucasvbr/hono-ejs`](https://github.com/LucasVbr/hono-ejs) do the same for Pug and EJS.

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
