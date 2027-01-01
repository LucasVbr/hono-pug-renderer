import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {tempuraRenderer, type TempuraRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: TempuraRendererOptions,
) {
  const app = new Hono();
  app.use('*', tempuraRenderer(viewPath, options));
  app.onError((error, c) => c.text(error.message, 500));
  app.get('/', (c) => c.render(template, locals));
  return app.request('/');
}

describe('render', () => {
  test('returns the page as HTML', async () => {
    const res = await render('index', {title: 'Hello', message: 'World'});

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toBe('<h1>Hello</h1><p>World</p>');
  });

  test('prints nothing for a missing variable it expects', async () => {
    const res = await render('index', {title: 'Hello'});
    expect(await res.text()).toBe('<h1>Hello</h1><p></p>');
  });

  test('escapes HTML in variables', async () => {
    const res = await render('index', {title: `<script>'"`});
    expect(await res.text()).toContain('<h1>&lt;script>&#39;&quot;</h1>');
  });

  test('prints HTML as is with triple braces', async () => {
    const res = await render('raw', {html: '<b>bold</b>'});
    expect(await res.text()).toBe('<p><b>bold</b></p>');
  });

  test('does not read variables as Tempura options', async () => {
    const res = await render('options', {props: 'a', blocks: 'b', cache: 'yes'});
    expect(await res.text()).toBe('<p>a</p><p>b</p><p>yes</p>');
  });

  test('ignores variables whose names cannot be JavaScript variables', async () => {
    const res = await render('names', {'title': 'T', 'data-id': 1, 'class': 'c', '$$1': 2});
    expect(await res.text()).toBe('<p>T</p>');
  });

  test('loops over a list', async () => {
    const res = await render('list', {items: ['a', '<b>']});
    expect(await res.text()).toBe('<ul><li>a</li><li>&lt;b></li></ul>');
  });

  test('renders a partial from the views directory, with its arguments', async () => {
    const res = await render('include', {name: 'Ada'});
    expect(await res.text()).toBe('<header>Hi Ada</header>');
  });

  test('renders a page between partials', async () => {
    const res = await render('page', {title: 'Home'});
    expect(await res.text()).toBe('<main><h1>Home</h1><p>Hello</p></main>');
  });

  test('renders a template from a subfolder, with partials named from the views directory', async () => {
    const res = await render('users/show', {name: 'Ada'});
    expect(await res.text()).toBe('<p>Ada</p><b>badge</b>');
  });

  test('reads partials from basedir', async () => {
    const res = await render('home', {}, path.join(views, 'users'), {basedir: views});
    expect(await res.text()).toBe('<header>Hi Ada</header>');
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });

  test('refuses a partial that climbs out of basedir', async () => {
    const res = await render('leak');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain('<p>secret</p>');
    expect(text).toContain(`is outside ${views}`);
  });

  test('refuses a partial whose name starts with ..', async () => {
    const res = await render('leak-parent');
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('SECRET');
  });
});

describe('errors', () => {
  test('names the template and the file when it does not exist', async () => {
    const res = await render('missing');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Template "missing" not found at ${path.join(views, 'missing.hbs')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.hbs');
    expect(await res.text()).toEndWith('leave out the .hbs extension');
  });

  test('names the file of a syntax error', async () => {
    const res = await render('syntax');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(`${path.join(views, 'syntax.hbs')}: Unterminated "if" block`);
  });

  test('names the file of a runtime error', async () => {
    const res = await render('runtime', {user: {}});
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toStartWith(`${path.join(views, 'runtime.hbs')}: `);
    // The reason comes from the JavaScript engine: only check it names the property.
    expect(text).toContain('first');
  });

  test('names the file that uses a variable it was not given', async () => {
    const res = await render('undeclared');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(`${path.join(views, 'undeclared.hbs')}: nope is not defined`);
  });

  test('names the partial that cannot be found and the file that uses it', async () => {
    const res = await render('missing-include');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `${path.join(views, 'missing-include.hbs')}: ` +
        `Partial "partials/nope" not found at ${path.join(views, 'partials', 'nope.hbs')}`,
    );
  });

  test('names the partial of an error in a partial', async () => {
    const res = await render('bad-include');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `${path.join(views, 'partials', 'broken.hbs')}: Unterminated "if" block`,
    );
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-tempura-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: TempuraRendererOptions) {
    const app = new Hono();
    app.use('*', tempuraRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.hbs'), '<p>{{#part}}</p>');
    await writeFile(path.join(dir, 'part.hbs'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'page.hbs'), '<div>{{#part}}</div>');
    await writeFile(path.join(dir, 'part.hbs'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps compiled templates and their partials when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads templates and their partials again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<div>after</div>');
  });
});
