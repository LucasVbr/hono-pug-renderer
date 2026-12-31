import path from 'node:path';
import {Hono} from 'hono';
import {ejsRenderer} from '../src';

const fruits = [
  {slug: 'apple', name: 'Apple', color: 'red'},
  {slug: 'banana', name: 'Banana', color: 'yellow'},
  {slug: 'kiwi', name: 'Kiwi', color: 'green'},
];

const app = new Hono();

app.use(ejsRenderer(path.join(import.meta.dirname, 'views')));

// EJS has no layouts: every page renders views/layout.ejs, which holds the
// whole HTML document and includes views/pages/<page>.ejs in its <main>.
app.get('/', (c) => c.render('layout', {page: 'index', title: 'Fruits', fruits}));

app.get('/fruits/:slug', (c) => {
  const fruit = fruits.find((fruit) => fruit.slug === c.req.param('slug'));
  if (!fruit) return c.notFound();
  return c.render('layout', {page: 'fruit', title: fruit.name, fruit});
});

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  fetch: app.fetch,
});

console.log(`Example running at ${server.url}`);
