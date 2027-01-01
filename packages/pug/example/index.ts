import path from 'node:path';
import {Hono} from 'hono';
import {pugRenderer} from '../src';

const fruits = [
  {slug: 'apple', name: 'Apple', color: 'red'},
  {slug: 'banana', name: 'Banana', color: 'yellow'},
  {slug: 'kiwi', name: 'Kiwi', color: 'green'},
];

const app = new Hono();

app.use(pugRenderer(path.join(import.meta.dirname, 'views')));

// Every page extends views/layout.pug, which holds the whole HTML document
// and leaves a `content` block for the page to fill.
app.get('/', (c) => c.render('pages/index', {title: 'Fruits', fruits}));

app.get('/fruits/:slug', (c) => {
  const fruit = fruits.find((fruit) => fruit.slug === c.req.param('slug'));
  if (!fruit) return c.notFound();
  return c.render('pages/fruit', {title: fruit.name, fruit});
});

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  fetch: app.fetch,
});

console.log(`Example running at ${server.url}`);
