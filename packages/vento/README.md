# hono-vento

[Vento](https://vento.js.org) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-vento
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {ventoRenderer} from '@lucasvbr/hono-vento';

const app = new Hono();

app.use(ventoRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```vento
{{# views/home.vto #}}
{{ layout "layout.vto" }}
<ul>
  {{ for item of items }}
    <li>{{ item }}</li>
  {{ /for }}
</ul>
{{ /layout }}
```

```vento
{{# views/layout.vto #}}
<!DOCTYPE html>
<html lang="en">
  <head>
    <title>{{ title }}</title>
  </head>
  <body>
    {{ content }}
  </body>
</html>
```

- `c.render('users/show')` renders `views/users/show.vto`.
- `{{ }}` escapes HTML, which Vento does not do on its own. Use the `safe` filter, as in `{{ html |> safe }}`, only with content you trust.
- A missing variable prints nothing.
- In templates, names keep their extension, as in Vento, and are read from the views folder, or from `basedir`: `{{ layout "layout.vto" }}`, `{{ include "partials/header.vto" { title } }}`. A name that starts with `./` or `../` is read from the folder of the current template.
- A page wraps itself in a layout with `{{ layout "layout.vto" }}...{{ /layout }}`, and the layout prints the page with `{{ content }}`. The layout sees the same variables as the page.
- An `include` or `layout` outside the views folder and `basedir` is refused, and so is an absolute path: if you set `basedir`, keep your views inside it.
- Filters call the methods of the value, as in `{{ title |> toUpperCase }}`. An unknown one is an error. Custom filters and plugins can't be added yet.
- Errors name the file and the line, including in layouts and includes. A JavaScript syntax error in an include only names the file: Vento does not know the line.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(ventoRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates in memory |
| `basedir` | the views folder | Folder that `include` and `layout` read from |

## Supported runtimes

It works on Node.js and Bun, with `import` or `require()`: Vento is only published as an ES module, so the package loads it the first time a page is rendered. It does not work on Cloudflare Workers: templates are read from the disk, which Workers do not allow.

## See also

The same renderer exists for other engines, each in its own package: see [hono-renderers](https://github.com/LucasVbr/hono-renderers#packages).

## Development

```bash
bun install
bun run typecheck
bun test
bun run example   # a small site at http://localhost:3000, from example/
```

Run these commands from `packages/vento`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
