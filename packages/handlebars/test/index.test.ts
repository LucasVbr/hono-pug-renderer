import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import Handlebars from 'handlebars';
import {Hono} from 'hono';
import {handlebarsRenderer, type HandlebarsRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: HandlebarsRendererOptions,
) {
  const app = new Hono();
  app.use('*', handlebarsRenderer(viewPath, options));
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

  test('does not read variables as Handlebars options', async () => {
    const res = await render('options', {partials: 'a', cache: 'yes'});
    expect(await res.text()).toBe('<p>a</p><p>yes</p>');
  });

  test('loads partials from the views directory', async () => {
    expect(await (await render('include')).text()).toBe('<header>Hi</header>');
  });

  test('loads the partials of partials, named as paths or strings', async () => {
    const res = await render('nested', {title: 'One'});
    expect(await res.text()).toBe('<ul><li>One</li></ul>');
  });

  test('loads a partial that calls itself', async () => {
    const res = await render('tree', {name: 'a', children: [{name: 'b', children: [{name: 'c'}]}]});
    expect(await res.text()).toBe('<i>a</i><i>b</i><i>c</i>');
  });

  test('renders a page inside its layout', async () => {
    const res = await render('page', {title: 'Hello'});
    expect(await res.text()).toBe('<main><p>Hello</p></main>');
  });

  test('renders a template from a subfolder', async () => {
    const res = await render('users/show', {name: 'Ada'});
    expect(await res.text()).toBe('<p>Ada</p><b>badge</b>');
  });

  test('loads partials and layouts from basedir', async () => {
    const res = await render('home', {}, path.join(views, 'users'), {basedir: views});
    expect(await res.text()).toBe('<main><header>Hi</header></main>');
  });

  test('uses the helpers registered on Handlebars', async () => {
    Handlebars.registerHelper('upper', (text: string) => text.toUpperCase());
    try {
      expect(await (await render('helper', {title: 'hi'})).text()).toBe('HI');
    } finally {
      Handlebars.unregisterHelper('upper');
    }
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });

  test('refuses a partial outside basedir', async () => {
    const res = await render('escape');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Partial "../outside" is outside ${views}, used in ${path.join(views, 'escape.hbs')}`,
    );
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

  test('names the file and the line of a syntax error', async () => {
    const res = await render('syntax');
    expect(res.status).toBe(500);
    expect(await res.text()).toStartWith(
        `${path.join(views, 'syntax.hbs')}: Parse error on line 3:`,
    );
  });

  test('names the partial of a syntax error', async () => {
    const res = await render('bad-partial');
    expect(await res.text()).toStartWith(
        `${path.join(views, 'partials', 'broken.hbs')}: Parse error on line 2:`,
    );
  });

  test('names the missing partial and the template that uses it', async () => {
    const res = await render('missing-partial');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Partial "partials/nope" not found at ${path.join(views, 'partials', 'nope.hbs')}` +
        `, used in ${path.join(views, 'missing-partial.hbs')}`,
    );
  });

  test('names the template that was rendering when an error happens', async () => {
    const res = await render('helper', {title: 'hi'});
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Missing helper: "upper" (while rendering ${path.join(views, 'helper.hbs')})`,
    );
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-handlebars-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: HandlebarsRendererOptions) {
    const app = new Hono();
    app.use('*', handlebarsRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.hbs'), '<p>{{> part}}</p>');
    await writeFile(path.join(dir, 'part.hbs'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'part.hbs'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps compiled templates and their partials when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads templates and their partials again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<p>after</p>');
  });
});
