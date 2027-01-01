import path from 'node:path';
import {Hono} from 'hono';
import {mustacheRenderer} from '../src';

const fruits = [
  {slug: 'apple', name: 'Apple', color: 'red'},
  {slug: 'banana', name: 'Banana', color: 'yellow'},
  {slug: 'kiwi', name: 'Kiwi', color: 'green'},
];

// A lambda: Mustache calls it with the text of the section `{{#lower}}...{{/lower}}`.
const lower = () => (text: string, render: (text: string) => string) =>
  render(text).toLowerCase();

const app = new Hono();

app.use(mustacheRenderer(path.join(import.meta.dirname, 'views')));

// Each page starts with `{{> partials/header}}` and ends with `{{> partials/footer}}`.
app.get('/', (c) => c.render('index', {title: 'Fruits', fruits}));

app.get('/fruits/:slug', (c) => {
  const fruit = fruits.find((fruit) => fruit.slug === c.req.param('slug'));
  if (!fruit) return c.notFound();
  return c.render('fruit', {title: fruit.name, fruit, lower});
});

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  fetch: app.fetch,
});

console.log(`Example running at ${server.url}`);
