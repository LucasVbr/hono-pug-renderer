import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {pugRenderer, type PugRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(template: string, locals?: Record<string, unknown>) {
  const app = new Hono();
  app.use('*', pugRenderer(views));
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

  test('works without variables', async () => {
    expect(await (await render('index')).text()).toBe('<h1></h1><p></p>');
  });

  test('escapes HTML in variables', async () => {
    const res = await render('index', {title: '<script>'});
    expect(await res.text()).toContain('<h1>&lt;script&gt;</h1>');
  });

  test('does not read variables as Pug options', async () => {
    const res = await render('options', {filename: 'a.txt', cache: 'yes'});
    expect(await res.text()).toBe('<p>a.txt</p><p>yes</p>');
  });

  test('resolves absolute includes from the views directory', async () => {
    expect(await (await render('include')).text()).toBe('<header>Hi</header>');
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });

  test('fails when the template does not exist', async () => {
    expect((await render('missing')).status).toBe(500);
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-pug-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: PugRendererOptions) {
    const app = new Hono();
    app.use('*', pugRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.pug'), 'p before');
    await app.request('/');
    await writeFile(path.join(dir, 'page.pug'), 'p after');
    return (await app.request('/')).text();
  }

  test('keeps the compiled template when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads the template again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<p>after</p>');
  });
});
