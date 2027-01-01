import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {liquidRenderer, type LiquidRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: LiquidRendererOptions,
) {
  const app = new Hono();
  app.use('*', liquidRenderer(viewPath, options));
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

  test('prints nothing for a missing variable', async () => {
    const res = await render('index', {title: 'Hello'});
    expect(await res.text()).toBe('<h1>Hello</h1><p></p>');
  });

  test('escapes HTML in variables', async () => {
    // Liquid alone prints <script> as is.
    const res = await render('index', {title: '<script>'});
    expect(await res.text()).toContain('<h1>&lt;script&gt;</h1>');
  });

  test('prints HTML as is with the raw filter', async () => {
    const res = await render('raw', {html: '<b>bold</b>'});
    expect(await res.text()).toBe('<p><b>bold</b></p>');
  });

  test('does not read variables as Liquid options', async () => {
    const res = await render('options', {outputEscape: 'a', cache: 'yes'});
    expect(await res.text()).toBe('<p>a</p><p>yes</p>');
  });

  test('renders partials from the views directory', async () => {
    const res = await render('include', {name: 'Ada'});
    expect(await res.text()).toBe('<header>Hi Ada</header>');
  });

  test('renders a page inside its layout', async () => {
    const res = await render('page', {title: 'Hello'});
    expect(await res.text()).toBe('<main><p>Hello</p></main>');
  });

  test('renders a template from a subfolder, with partials relative to it', async () => {
    const res = await render('users/show', {name: 'Ada'});
    expect(await res.text()).toBe('<p>Ada</p><b>badge</b>');
  });

  test('reads layouts and partials from basedir', async () => {
    const res = await render('home', {}, path.join(views, 'users'), {basedir: views});
    expect(await res.text()).toBe('<main><header>Hi Ada</header></main>');
  });

  test('applies the built-in filters', async () => {
    expect(await (await render('filters', {title: 'hi'})).text()).toBe('HI');
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });

  test('refuses a partial in a folder whose name starts like basedir', async () => {
    const res = await render('leak');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain('SECRET');
    expect(text).toContain('Failed to lookup "../views-private/secret"');
  });
});

describe('errors', () => {
  test('names the template and the file when it does not exist', async () => {
    const res = await render('missing');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Template "missing" not found at ${path.join(views, 'missing.liquid')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.liquid');
    expect(await res.text()).toEndWith('leave out the .liquid extension');
  });

  test('names the file and the line of a syntax error', async () => {
    const res = await render('syntax');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain('not closed');
    expect(text).toContain(`file:${path.join(views, 'syntax.liquid')}, line:2`);
  });

  test('refuses an unknown filter', async () => {
    // Liquid alone prints the value without the filter.
    const res = await render('filter', {title: 'a'});
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain('undefined filter: nofilter');
    expect(text).toContain(`file:${path.join(views, 'filter.liquid')}, line:2`);
  });

  test('names the partial that cannot be found and the file that uses it', async () => {
    const res = await render('missing-partial');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain('Failed to lookup "partials/nope"');
    expect(text).toContain(`file:${path.join(views, 'missing-partial.liquid')}, line:2`);
  });

  test('names the file and the line of an error in a partial', async () => {
    const res = await render('bad-partial');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain('tag "nosuchtag" not found');
    expect(text).toContain(`file:${path.join(views, 'partials', 'broken.liquid')}, line:2`);
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-liquid-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: LiquidRendererOptions) {
    const app = new Hono();
    app.use('*', liquidRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.liquid'), '<p>{% render "part" %}</p>');
    await writeFile(path.join(dir, 'part.liquid'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'page.liquid'), '<div>{% render "part" %}</div>');
    await writeFile(path.join(dir, 'part.liquid'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps parsed templates and their partials when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads templates and their partials again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<div>after</div>');
  });
});
