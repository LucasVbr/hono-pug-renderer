import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {nunjucksRenderer, type NunjucksRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: NunjucksRendererOptions,
) {
  const app = new Hono();
  app.use('*', nunjucksRenderer(viewPath, options));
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
    const res = await render('index', {title: '<script>'});
    expect(await res.text()).toContain('<h1>&lt;script&gt;</h1>');
  });

  test('does not read variables as Nunjucks options', async () => {
    const res = await render('options', {autoescape: 'a', cache: 'yes'});
    expect(await res.text()).toBe('<p>a</p><p>yes</p>');
  });

  test('includes templates from the views directory', async () => {
    expect(await (await render('include')).text()).toBe('<header>Hi</header>');
  });

  test('renders a page inside the layout it extends', async () => {
    const res = await render('page', {title: 'Hello'});
    expect(await res.text()).toBe('<main><p>Hello</p></main>');
  });

  test('renders a template from a subfolder, with includes relative to it', async () => {
    const res = await render('users/show', {name: 'Ada'});
    expect(await res.text()).toBe('<p>Ada</p><b>badge</b>');
  });

  test('reads layouts and includes from basedir', async () => {
    const res = await render('home', {}, path.join(views, 'users'), {basedir: views});
    expect(await res.text()).toBe('<main><header>Hi</header></main>');
  });

  test('imports macros', async () => {
    expect(await (await render('macro')).text()).toBe('<input name="email">');
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });

  test('refuses an include in a folder whose name starts like basedir', async () => {
    // Nunjucks alone reads test/views-private/secret.njk here.
    const res = await render('leak');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain('SECRET');
    const secret = path.join(import.meta.dir, 'views-private', 'secret.njk');
    expect(text).toContain(`Template "${secret}" is outside ${views}`);
  });
});

describe('errors', () => {
  test('names the template and the file when it does not exist', async () => {
    const res = await render('missing');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Template "missing" not found at ${path.join(views, 'missing.njk')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.njk');
    expect(await res.text()).toEndWith('leave out the .njk extension');
  });

  test('names the file of a syntax error', async () => {
    const res = await render('syntax');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain(`(${path.join(views, 'syntax.njk')})`);
    expect(text).toContain('expected elif, else, or endif');
  });

  test('names the file of a runtime error', async () => {
    const res = await render('filter', {title: 'a'});
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain(`(${path.join(views, 'filter.njk')})`);
    expect(text).toContain('filter not found: nofilter');
  });

  test('names the include that cannot be found and the file that uses it', async () => {
    const res = await render('missing-include');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain(`(${path.join(views, 'missing-include.njk')})`);
    expect(text).toContain('template not found: partials/nope.njk');
  });

  test('answers an error in an include instead of stopping the process', async () => {
    const res = await render('bad-include');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain(`(${path.join(views, 'partials', 'broken.njk')}) [Line 2, Column 8]`);
    expect(text).toContain('unexpected token: }}');
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-nunjucks-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: NunjucksRendererOptions) {
    const app = new Hono();
    app.use('*', nunjucksRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.njk'), '<p>{% include "part.njk" %}</p>');
    await writeFile(path.join(dir, 'part.njk'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'part.njk'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps compiled templates and their includes when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads templates and their includes again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<p>after</p>');
  });
});
