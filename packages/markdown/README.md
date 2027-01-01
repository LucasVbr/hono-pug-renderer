# hono-markdown

Markdown renderer for [Hono](https://hono.dev), with [markdown-it](https://github.com/markdown-it/markdown-it): keep your pages in a folder of Markdown files and render them with `c.render()`.

```bash
npm install @lucasvbr/hono-markdown
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {html} from 'hono/html';
import {markdownRenderer} from '@lucasvbr/hono-markdown';

const app = new Hono();

app.use(markdownRenderer('./views', {
  layout: (content, {title}) => html`<!DOCTYPE html>
<html lang="en">
  <head>
    <title>${title}</title>
  </head>
  <body>
    ${content}
  </body>
</html>`,
}));

app.get('/', (c) => c.render('home', {title: 'Home'}));

export default app;
```

```markdown
<!-- views/home.md -->
# Welcome

Some *Markdown*.
```

- `c.render('posts/hello')` renders `views/posts/hello.md`.
- Markdown has no variables: those given to `c.render()` go to the `layout`. Write it with Hono's `html` helper, as above: it escapes the variables, and prints `content`, the HTML of the file, as is.
- Without a `layout`, the response is the HTML of the file alone.
- HTML written in the Markdown is escaped, and links to `javascript:` URLs are not made, as in markdown-it. To allow HTML, or to add plugins, give your own markdown-it instance: `markdown: new MarkdownIt({html: true}).use(plugin)`.
- Front matter is not read: the Markdown file is only the content of the page.

The [example](example) folder is a complete site built this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'views')` to start it from anywhere.

## Options

```js
app.use(markdownRenderer('./views', {cache: true, layout, markdown}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep the HTML of Markdown files in memory |
| `layout` | none | `(content, locals) => html`: the page around the HTML of each file |
| `markdown` | `new MarkdownIt()` | The markdown-it instance, with its options and plugins |

## Supported runtimes

It works on Node.js and Bun, with `import` or `require()`. It does not work on Cloudflare Workers: files are read from the disk, which Workers do not allow.

## See also

The same renderer exists for other engines, each in its own package: see [hono-renderers](https://github.com/LucasVbr/hono-renderers#packages).

## Development

```bash
bun install
bun run typecheck
bun test
bun run example   # a small site at http://localhost:3000, from example/
```

Run these commands from `packages/markdown`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
