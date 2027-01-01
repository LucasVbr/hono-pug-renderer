import path from 'node:path';
import Handlebars from 'handlebars';
import {Hono} from 'hono';
import {handlebarsRenderer} from '../src';

const fruits = [
  {slug: 'apple', name: 'Apple', color: 'red'},
  {slug: 'banana', name: 'Banana', color: 'yellow'},
  {slug: 'kiwi', name: 'Kiwi', color: 'green'},
];

// Helpers are registered on Handlebars itself.
Handlebars.registerHelper('lower', (text: string) => text.toLowerCase());

const app = new Hono();

app.use(handlebarsRenderer(path.join(import.meta.dirname, 'views')));

// Each page wraps itself in views/layout.hbs with `{{#> layout}}...{{/layout}}`.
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
