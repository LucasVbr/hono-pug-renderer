# hono-edge

[Edge](https://edgejs.dev) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-edge
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {edgeRenderer} from '@lucasvbr/hono-edge';

const app = new Hono();

app.use(edgeRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```edge
{{-- views/home.edge --}}
@layout({ title })
  <ul>
    @each(item in items)
      <li>{{ item }}</li>
    @end
  </ul>
@end
```

```edge
{{-- views/components/layout.edge --}}
<!DOCTYPE html>
<html lang="en">
  <head>
    <title>{{ title }}</title>
  </head>
  <body>
    {{{ await $slots.main() }}}
  </body>
</html>
```

- `c.render('users/show')` renders `views/users/show.edge`.
- `{{ }}` escapes HTML and `{{{ }}}` does not: only use `{{{ }}}` with content you trust.
- A missing variable prints `undefined`. Use `{{ title ?? '' }}` for an optional one.
- A tag such as `@include` or `@if` must be on its own line.
- In templates, names have no extension and are always read from the views folder, or from `basedir`, even in a subfolder: `@include('partials/header')`, `@component('components/card')`. Edge has no names relative to the current template.
- A file in the `components` folder is also a tag: `components/layout.edge` is `@layout() ... @end`, and `@!card()` when it has no content. A component only sees the variables passed to it, such as `{ title }` above. A layout is a component that prints its content with `{{{ await $slots.main() }}}`.
- An include or component outside the views folder and `basedir` is refused, and so is an absolute path: if you set `basedir`, keep your views inside it.
- Errors name the file and the line, including in includes and components.
- Custom tags, globals and plugins can't be added yet.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(edgeRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates, includes and components in memory |
| `basedir` | the views folder | Folder that `@include` and `@component` read from, and whose `components` folder gives the tags |

## Supported runtimes

It works on Node.js and Bun. Edge is only published as an ES module: with `require()`, it needs Node.js 20.19, 22.12 or later. It does not work on Cloudflare Workers: templates are read from the disk, which Workers do not allow.

## See also

The same renderer exists for other engines, each in its own package: see [hono-renderers](https://github.com/LucasVbr/hono-renderers#packages).

## Development

```bash
bun install
bun run typecheck
bun test
bun run example   # a small site at http://localhost:3000, from example/
```

Run these commands from `packages/edge`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
