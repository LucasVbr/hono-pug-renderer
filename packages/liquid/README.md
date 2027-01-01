# hono-liquid

[Liquid](https://liquidjs.com) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-liquid
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {liquidRenderer} from '@lucasvbr/hono-liquid';

const app = new Hono();

app.use(liquidRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```liquid
{% comment %} views/home.liquid {% endcomment %}
{% layout "layout" %}

{% block content %}
<ul>
  {% for item in items %}
    <li>{{ item }}</li>
  {% endfor %}
</ul>
{% endblock %}
```

```liquid
{% comment %} views/layout.liquid {% endcomment %}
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

- `c.render('users/show')` renders `views/users/show.liquid`.
- `{{ }}` escapes HTML, which Liquid does not do on its own. Use the `raw` filter, as in `{{ html | raw }}`, only with content you trust.
- A missing variable prints nothing.
- In templates, names have no extension and are read from the views folder, or from `basedir`: `{% layout "layout" %}`, `{% render "partials/header", title: title %}`. A name that starts with `./` or `../` is read from the folder of the current template.
- A partial called with `render` only sees the variables passed to it, as `title: title` above. `include` sees all of them.
- A layout, partial or include outside `basedir` is refused: if you set it, keep your views inside it.
- The built-in filters are available, such as `upcase`, `downcase`, `date` or `replace`. An unknown filter is an error, where Liquid would ignore it. Custom filters and tags can't be added yet.
- Errors name the file and the line, including in layouts and partials.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(liquidRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep parsed templates in memory |
| `basedir` | the views folder | Folder that `layout`, `render` and `include` read from |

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

Run these commands from `packages/liquid`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
