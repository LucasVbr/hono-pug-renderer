import path from 'node:path';
import {Hono} from 'hono';
import {compile} from 'tempura';
import {mjmlRenderer} from '../src';

const app = new Hono();

// MJML has no variables: Tempura fills them in the HTML that MJML made, and
// escapes them. Any template engine that takes a string works the same way.
app.use(mjmlRenderer(path.join(import.meta.dirname, 'views'), {
  template: (html, locals) => compile(html, {props: Object.keys(locals)})(locals) as string,
}));

// Preview the welcome email in the browser: /?name=Ada
app.get('/', (c) => c.render('welcome', {name: c.req.query('name') ?? 'friend'}));

const server = Bun.serve({
  port: Number(process.env.PORT ?? 3000),
  fetch: app.fetch,
});

console.log(`Example running at ${server.url}`);
