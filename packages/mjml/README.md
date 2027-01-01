# hono-mjml

[MJML](https://mjml.io) renderer for [Hono](https://hono.dev): write emails in MJML, keep them in a folder and render them as HTML with `c.render()`, to preview them in a browser.

```bash
npm install @lucasvbr/hono-mjml
```

## Usage

```js
// index.js
import {Hono} from 'hono';
import {compile} from 'tempura';
import {mjmlRenderer} from '@lucasvbr/hono-mjml';

const app = new Hono();

app.use(mjmlRenderer('./emails', {
  // MJML has no variables: a template engine fills them in.
  template: (html, locals) => compile(html, {props: Object.keys(locals)})(locals),
}));

app.get('/welcome', (c) => c.render('welcome', {name: 'Ada'}));

export default app;
```

```xml
<!-- emails/welcome.mjml -->
<mjml>
  <mj-body>
    <mj-section>
      <mj-column>
        <mj-text>Welcome, {{ name }}!</mj-text>
      </mj-column>
    </mj-section>
    <mj-include path="partials/footer.mjml" />
  </mj-body>
</mjml>
```

- `c.render('users/welcome')` renders `emails/users/welcome.mjml`.
- MJML has no variables, and keeps `{{ name }}` as written. The `template` option gets the HTML that MJML made and the variables given to `c.render()`: fill them in with any template engine that takes a string, such as Tempura, Handlebars or Eta, and let it escape them. Without this option, `c.render()` takes no variables, and giving some is an error.
- `mj-include` reads files relative to the template that includes them, as in MJML, and only inside the views folder and `basedir`. One outside them, or one that does not exist, is an error: MJML alone only leaves a comment.
- A template that MJML does not accept, such as `mj-text` directly inside `mj-section`, is an error that names the file and the line, and the file that includes it.
- MJML's own dependencies have known issues: run `npm audit` in your project. They are about very deeply nested documents, which your own templates are not.

The [example](example) folder previews an email this way: `bun run example`.

A relative folder is resolved from where you start the app. Use `path.join(import.meta.dirname, 'emails')` to start it from anywhere.

## Options

```js
app.use(mjmlRenderer('./emails', {cache: true, template}));
```

| Option | Default | Description |
|---|---|---|
| `cache` | `true` when `NODE_ENV` is `production` | Keep the HTML that MJML made in memory: MJML is slow |
| `basedir` | the views folder | Another folder that `mj-include` can read from |
| `template` | none | `(html, locals) => string`: fills in the variables |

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

Run these commands from `packages/mjml`. Git-flow, versions and publishing are described in the [repository README](https://github.com/LucasVbr/hono-renderers#development).

## Author

[@LucasVbr](https://github.com/LucasVbr)

## License

MIT
