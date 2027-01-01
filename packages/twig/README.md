# hono-twig

[Twig](https://twig.symfony.com) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-twig
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {twigRenderer} from '@lucasvbr/hono-twig';

const app = new Hono();

app.use(twigRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```twig
{# views/home.twig #}
{% extends "layout.twig" %}

{% block content %}
<ul>
  {% for item in items %}
    <li>{{ item }}</li>
  {% endfor %}
</ul>
{% endblock %}
```

```twig
{# views/layout.twig #}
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

- `c.render('users/show')` renders `views/users/show.twig`.
- `{{ }}` escapes HTML, which Twing does not do on its own. Use the `raw` filter, as in `{{ html|raw }}`, only with content you trust.
- A missing variable prints nothing.
- In templates, names keep their extension, as in Twig, and are read from the views folder, or from `basedir`: `{% extends "layout.twig" %}`, `{% include "partials/header.twig" with {title: title} %}`. A name that starts with `./` or `../` is read from the folder of the current template.
- An `extends`, `include`, `embed` or `import` outside the views folder and `basedir` is refused, and so is an absolute path: if you set `basedir`, keep your views inside it.
- The built-in filters, functions and tests of Twig are available, such as `upper`, `date`, `default` or `cycle`. An unknown filter or function is an error. Custom ones, and the filters Drupal or Symfony add, such as `t` or `trans`, can't be added yet.
- Errors name the file, the line and the column, including in layouts and includes.
- Templates are rendered by [Twing](https://github.com/twing-api/twing), the JavaScript implementation of Twig closest to the PHP one.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(twigRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates in memory |
| `basedir` | the views folder | Folder that `extends`, `include`, `embed` and `import` read from |

## Supported runtimes

It works on Node.js and Bun. It does not work on Cloudflare Workers: templates are read from the disk, which Workers do not allow.

## See also

The same renderer exists for other engines, each in its own package: see [hono-renderers](https://github.com/LucasVbr/hono-renderers#packages).

## Development

```bash
bun install
bun run typecheck
bun test
bun run example   # a small site at http://localhost:3000, from example/
```

Run these commands from `packages/twig`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
