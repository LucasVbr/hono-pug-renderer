# hono-mustache

[Mustache](https://mustache.github.io) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-mustache
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {mustacheRenderer} from '@lucasvbr/hono-mustache';

const app = new Hono();

app.use(mustacheRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```mustache
{{! views/home.mustache }}
{{> partials/header}}
<ul>
  {{#items}}
    <li>{{.}}</li>
  {{/items}}
</ul>
{{> partials/footer}}
```

```mustache
{{! views/partials/header.mustache }}
<!DOCTYPE html>
<html lang="en">
  <head>
    <title>{{title}}</title>
  </head>
  <body>
```

```mustache
{{! views/partials/footer.mustache }}
  </body>
</html>
```

- `c.render('users/show')` renders `views/users/show.mustache`.
- `{{ }}` escapes HTML and `{{{ }}}` does not: only use `{{{ }}}` with content you trust. Mustache also escapes `/` and `=`, which browsers show as they are.
- A missing variable prints nothing. Mustache looks it up in the enclosing sections too: in a recursive partial, give the last level an empty list.
- `{{> partials/header}}` loads `partials/header.mustache` from the views folder, and so do the partials it calls. The name is always read from the views folder, or from `basedir`. A missing partial is an error, not an empty string.
- Mustache has no layouts: share the top and the bottom of your pages with partials, as above.
- Mustache has no helpers: pass a lambda in the variables instead, such as `{lower: () => (text, render) => render(text).toLowerCase()}` for `{{#lower}}{{name}}{{/lower}}`.
- Errors name the file: the line of a syntax error, or the page being rendered.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(mustacheRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep templates and partials in memory |
| `basedir` | the views folder | Folder of partials, such as `{{> partials/header}}` |

## Supported runtimes

It works on Node.js and Bun. It does not work on Cloudflare Workers: templates are read from the disk at runtime, which Workers do not allow.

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
