# hono-tempura

[Tempura](https://github.com/lukeed/tempura) renderer for [Hono](https://hono.dev): keep your templates in a folder and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-tempura
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {tempuraRenderer} from '@lucasvbr/hono-tempura';

const app = new Hono();

app.use(tempuraRenderer('./views'));

app.get('/', (c) => c.render('home', {title: 'Home', items: ['One', 'Two']}));

export default app;
```

```hbs
{{! views/home.hbs }}
{{#partials/top title=title}}
<ul>
  {{#each items as item}}
  <li>{{ item }}</li>
  {{/each}}
</ul>
{{#partials/bottom}}
```

```hbs
{{! views/partials/top.hbs }}
<!DOCTYPE html>
<html lang="en">
  <head>
    <title>{{ title }}</title>
  </head>
  <body>
```

- `c.render('users/show')` renders `views/users/show.hbs`. Templates end with `.hbs`, as in Tempura.
- `{{ }}` escapes HTML, and `{{{ }}}` prints it as is: use it only with content you trust.
- Every variable given to `c.render()` can be used in the template. A variable that is not given is an error, as in Tempura, unless the template expects it with `{{#expect name}}`: then it prints nothing. Variables whose name cannot be a JavaScript variable, such as `data-id` or `class`, are left out.
- Tempura has no includes: here, a block that is not one of its own, such as `{{#partials/header title=title}}`, renders the template of that name, `views/partials/header.hbs`. It sees only the arguments of the block, such as `title`. Names are read from the views folder, or from `basedir`, never from the folder of the current template.
- Tempura has no layouts either: start and end each page with a partial, as above.
- A partial outside the views folder and `basedir`, such as `{{#partials/../../secret}}`, is refused.
- Errors name the file, including in partials. Tempura does not know the line.
- Custom blocks can't be added yet.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(tempuraRenderer('./views', {cache: true}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep compiled templates in memory |
| `basedir` | the views folder | Folder that partials are read from |

## Supported runtimes

It works on Node.js and Bun, with `import` or `require()`. It does not work on Cloudflare Workers: templates are read from the disk, which Workers do not allow.

## See also

The same renderer exists for other engines, each in its own package: see [hono-renderers](https://github.com/LucasVbr/hono-renderers#packages).

## Development

```bash
bun install
bun run typecheck
bun test
bun run example   # a small site at http://localhost:3000, from example/
```

Run these commands from `packages/tempura`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
