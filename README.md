# hono-nunjucks

[Nunjucks](https://mozilla.github.io/nunjucks/) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-nunjucks
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {nunjucksRenderer} from '@lucasvbr/hono-nunjucks';

const app = new Hono();

app.use(nunjucksRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```jinja
{# views/home.njk #}
{% extends "layout.njk" %}

{% block content %}
<ul>
  {% for item in items %}
    <li>{{ item }}</li>
  {% endfor %}
</ul>
{% endblock %}
```

```jinja
{# views/layout.njk #}
<!DOCTYPE html>
<html lang="en">
  <head>
    <title>{{ title }}</title>
  </head>
  <body>
    {% block content %}{% endblock %}
  </body>
</html>
```

- `c.render('users/show')` renders `views/users/show.njk`.
- `{{ }}` escapes HTML. Use the `safe` filter, as in `{{ html | safe }}`, only with content you trust.
- A missing variable prints nothing.
- In templates, names keep their extension and are read from the views folder, or from `basedir`: `{% extends "layout.njk" %}`, `{% include "partials/header.njk" %}`, `{% import "macros.njk" as m %}`. A name that starts with `./` or `../` is read from the folder of the current template.
- A template outside `basedir` is refused: if you set it, keep your views inside it.
- The built-in filters are available, such as `upper`, `lower`, `replace` or `truncate`. Custom filters can't be added yet.
- Errors name the file, and the line when Nunjucks knows it, including in layouts and includes.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(nunjucksRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates in memory |
| `basedir` | the views folder | Folder that `extends`, `include` and `import` read from |

## Supported runtimes

It works on Node.js and Bun. It does not work on Cloudflare Workers: templates are read from the disk and compiled at runtime, which Workers do not allow.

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
