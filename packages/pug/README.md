# hono-pug

[Pug](https://pugjs.org) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-pug
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {pugRenderer} from '@lucasvbr/hono-pug';

const app = new Hono();

app.use(pugRenderer('./views'));

app.get('/', (c) => c.render('pages/home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```pug
//- views/layout.pug
doctype html
html(lang='en')
  head
    title= title
  body
    block content
```

```pug
//- views/pages/home.pug
extends /layout

block content
  ul
    each item in items
      li= item
```

- `c.render('users/show')` renders `views/users/show.pug`.
- `=` and `#{}` escape HTML and `!=` and `!{}` do not: only use `!=` and `!{}` with content you trust.
- A missing variable renders as nothing: Pug does not throw an error.
- Pug has layouts: a page `extends` the layout and fills its `block`, as above. The layout sees the same variables as the page.
- Errors name the file and the line, including in includes and layouts.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(pugRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates in memory |
| `basedir` | the views folder | Root of absolute includes and extends, such as `include /partials/header` |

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

Run these commands from `packages/pug`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
