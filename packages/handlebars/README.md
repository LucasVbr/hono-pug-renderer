# hono-handlebars

[Handlebars](https://handlebarsjs.com) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-handlebars
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {handlebarsRenderer} from '@lucasvbr/hono-handlebars';

const app = new Hono();

app.use(handlebarsRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```handlebars
{{!-- views/home.hbs --}}
{{#> layout}}
<ul>
  {{#each items}}
    <li>{{this}}</li>
  {{/each}}
</ul>
{{/layout}}
```

```handlebars
{{!-- views/layout.hbs --}}
<!DOCTYPE html>
<html lang="en">
  <head>
    <title>{{title}}</title>
  </head>
  <body>
    {{> @partial-block}}
  </body>
</html>
```

- `c.render('users/show')` renders `views/users/show.hbs`.
- `{{ }}` escapes HTML and `{{{ }}}` does not: only use `{{{ }}}` with content you trust.
- A missing variable prints nothing.
- `{{> partials/header}}` loads `partials/header.hbs` from the views folder, and so do the partials it calls. The name is always read from the views folder, or from `basedir`.
- A page wraps itself in a layout with `{{#> layout}}...{{/layout}}`, and the layout prints the page with `{{> @partial-block}}`.
- Partial names must be written in the template: a dynamic partial, such as `{{> (lookup . 'name')}}`, is not loaded.
- Register helpers on Handlebars itself: `import Handlebars from 'handlebars'`, then `Handlebars.registerHelper('lower', (text) => text.toLowerCase())`.
- Errors name the file: the line of a syntax error, the template that uses a missing partial, or the page being rendered.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(handlebarsRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates and partials in memory |
| `basedir` | the views folder | Folder of partials and layouts, such as `{{> partials/header}}` |

## Supported runtimes

It works on Node.js and Bun. It does not work on Cloudflare Workers: templates are read from the disk and compiled at runtime, which Workers do not allow.

## See also

The same renderer exists for other engines, each in its own package: see [hono-renderers](https://github.com/LucasVbr/hono-renderers#packages).

## Development

```bash
bun install
bun run typecheck
bun test
bun run example   # a small site at http://localhost:3000, from example/
```

Run these commands from `packages/handlebars`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
