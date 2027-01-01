import path from 'node:path';
import {Hono} from 'hono';
import {tempuraRenderer} from '../src';

const fruits = [
  {slug: 'apple', name: 'Apple', color: 'red'},
  {slug: 'banana', name: 'Banana', color: 'yellow'},
  {slug: 'kiwi', name: 'Kiwi', color: 'green'},
];

const app = new Hono();

app.use(tempuraRenderer(path.join(import.meta.dirname, 'views')));

// Each page starts with {{#partials/top}} and ends with {{#partials/bottom}}.
app.get('/', (c) => c.render('index', {title: 'Fruits', fruits}));

app.get('/fruits/:slug', (c) => {
  const fruit = fruits.find((fruit) => fruit.slug === c.req.param('slug'));
  if (!fruit) return c.notFound();
  return c.render('fruit', {title: fruit.name, fruit});
});

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  fetch: app.fetch,
});

console.log(`Example running at ${server.url}`);
