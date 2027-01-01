import path from 'node:path';
import {Hono} from 'hono';
import {html} from 'hono/html';
import {markdownRenderer} from '../src';

const fruits = [
  {slug: 'apple', name: 'Apple'},
  {slug: 'banana', name: 'Banana'},
  {slug: 'kiwi', name: 'Kiwi'},
];

const app = new Hono();

// Each Markdown file is put in this layout: `html` escapes the variables and
// prints `content`, the HTML of the file, as is.
app.use(markdownRenderer(path.join(import.meta.dirname, 'views'), {
  layout: (content, {title}) => html`<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title} · hono-markdown example</title>
    <style>
      body {
        font-family: system-ui, sans-serif;
        max-width: 40rem;
        margin: 2rem auto;
        padding: 0 1rem;
      }
    </style>
  </head>
  <body>
    <header>
      <a href="/">hono-markdown example</a>
    </header>
    <main>
      ${content}
    </main>
    <footer>
      <p>Written in Markdown, rendered by hono-markdown.</p>
    </footer>
  </body>
</html>`,
}));

app.get('/', (c) => c.render('index', {title: 'Fruits'}));

app.get('/fruits/:slug', (c) => {
  const fruit = fruits.find((fruit) => fruit.slug === c.req.param('slug'));
  if (!fruit) return c.notFound();
  return c.render(`fruits/${fruit.slug}`, {title: fruit.name});
});

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  fetch: app.fetch,
});

console.log(`Example running at ${server.url}`);
