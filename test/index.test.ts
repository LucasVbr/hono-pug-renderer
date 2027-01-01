import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {mustacheRenderer, type MustacheRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: MustacheRendererOptions,
) {
  const app = new Hono();
  app.use('*', mustacheRenderer(viewPath, options));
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

  test('does not read variables as Mustache options', async () => {
    const res = await render('options', {partials: 'a', cache: 'yes'});
    expect(await res.text()).toBe('<p>a</p><p>yes</p>');
  });

  test('loads partials from the views directory', async () => {
    expect(await (await render('include')).text()).toBe('<header>Hi</header>');
  });

  test('loads the partials of partials', async () => {
    const res = await render('nested', {title: 'One'});
    expect(await res.text()).toBe('<ul><li>One</li></ul>');
  });

  test('loads a partial that calls itself', async () => {
    // Mustache looks a missing name up in the parents: the last one needs `children: []`.
    const tree = {name: 'a', children: [{name: 'b', children: [{name: 'c', children: []}]}]};
    const res = await render('tree', tree);
    expect(await res.text()).toBe('<i>a</i><i>b</i><i>c</i>');
  });

  test('shares the top and the bottom of pages with partials', async () => {
    const res = await render('page', {title: 'Hello'});
    expect(await res.text()).toBe('<main><p>Hello</p></main>');
  });

  test('renders a template from a subfolder', async () => {
    const res = await render('users/show', {name: 'Ada'});
    expect(await res.text()).toBe('<p>Ada</p><b>badge</b>');
  });

  test('loads partials from basedir', async () => {
    const res = await render('home', {}, path.join(views, 'users'), {basedir: views});
    expect(await res.text()).toBe('<header>Hi</header>');
  });

  test('runs the lambdas given in locals', async () => {
    const upper = () => (text: string, render: (text: string) => string) =>
      render(text).toUpperCase();
    expect(await (await render('lambda', {title: 'hi', upper})).text()).toBe('HI');
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });

  test('refuses a partial outside basedir', async () => {
    const res = await render('escape');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(`Partial "../outside" is outside ${views}`);
  });
});

describe('errors', () => {
  test('names the template and the file when it does not exist', async () => {
    const res = await render('missing');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Template "missing" not found at ${path.join(views, 'missing.mustache')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.mustache');
    expect(await res.text()).toEndWith('leave out the .mustache extension');
  });

  test('names the file and the line of a syntax error', async () => {
    const res = await render('syntax');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `${path.join(views, 'syntax.mustache')}:3: Unclosed section "list" at 13`,
    );
  });

  test('names the partial of a syntax error', async () => {
    const res = await render('bad-partial');
    expect(await res.text()).toBe(
        `${path.join(views, 'partials', 'broken.mustache')}:2: Unclosed tag at 8`,
    );
  });

  test('does not report an endless partial as a syntax error', async () => {
    // Without `children: []`, the last one finds the children of its parent.
    const res = await render('tree', {name: 'a', children: [{name: 'b'}]});
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toEndWith(`(while rendering ${path.join(views, 'tree.mustache')})`);
    expect(text).not.toStartWith(path.join(views, 'partials'));
  });

  test('fails on a missing partial instead of printing nothing', async () => {
    const res = await render('missing-partial');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Partial "partials/nope" not found at ${path.join(views, 'partials', 'nope.mustache')}`,
    );
  });

  test('names the template that was rendering when an error happens', async () => {
    const upper = () => () => {
      throw new Error('boom');
    };
    const res = await render('lambda', {upper});
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `boom (while rendering ${path.join(views, 'lambda.mustache')})`,
    );
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-mustache-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: MustacheRendererOptions) {
    const app = new Hono();
    app.use('*', mustacheRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.mustache'), '<p>{{> part}}</p>');
    await writeFile(path.join(dir, 'part.mustache'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'part.mustache'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps templates and their partials when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads templates and their partials again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<p>after</p>');
  });
});
