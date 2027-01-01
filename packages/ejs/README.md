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
- Includes must stay in the views folder or in `basedir`: an include that leaves them, such as `include('../secret')`, throws an error.
- Errors name the file and the line, including in includes.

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

The same renderer exists for other engines, each in its own package: see [hono-renderers](https://github.com/LucasVbr/hono-renderers#packages).

## Development

```bash
bun install
bun run typecheck
bun test
bun run example   # a small site at http://localhost:3000, from example/
```

Run these commands from `packages/ejs`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT

