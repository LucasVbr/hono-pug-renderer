import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {edgeRenderer, type EdgeRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: EdgeRendererOptions,
) {
  const app = new Hono();
  app.use('*', edgeRenderer(viewPath, options));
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

  test('prints a missing variable as undefined', async () => {
    const res = await render('index', {title: 'Hello'});
    expect(await res.text()).toBe('<h1>Hello</h1><p>undefined</p>');
  });

  test('escapes HTML in variables', async () => {
    const res = await render('index', {title: '<script>'});
    expect(await res.text()).toContain('<h1>&lt;script&gt;</h1>');
  });

  test('prints HTML as is with triple braces', async () => {
    const res = await render('raw', {html: '<b>bold</b>'});
    expect(await res.text()).toBe('<p><b>bold</b></p>');
  });

  test('does not read variables as Edge options', async () => {
    const res = await render('options', {filename: 'a', cache: 'yes'});
    expect(await res.text()).toBe('<p>a</p><p>yes</p>');
  });

  test('includes templates from the views directory', async () => {
    const res = await render('include', {name: 'Ada'});
    expect(await res.text()).toBe('<header>Hi Ada</header>');
  });

  test('renders a page inside a layout component', async () => {
    const res = await render('page', {title: 'Hello'});
    expect(await res.text()).toBe('<main><p>Hello</p></main>');
  });

  test('renders a component from the components folder by its tag name', async () => {
    expect(await (await render('tag')).text()).toBe('<div class="card">Ada</div>');
  });

  test('renders a template from a subfolder', async () => {
    const res = await render('users/show', {name: 'Ada'});
    expect(await res.text()).toBe('<p>Ada</p><b>badge</b>');
  });

  test('reads includes and components from basedir', async () => {
    const res = await render('home', {name: 'Ada'}, path.join(views, 'users'), {basedir: views});
    expect(await res.text()).toBe('<main><header>Hi Ada</header></main>');
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });

  test('refuses an include in a folder whose name starts like basedir', async () => {
    const res = await render('leak');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain('SECRET');
    expect(text).toContain(`is outside ${views}`);
  });

  test('refuses an include given as an absolute path outside basedir', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'hono-edge-'));
    try {
      await mkdir(path.join(dir, 'views'));
      await writeFile(path.join(dir, 'secret.edge'), 'SECRET');
      const secret = path.join(dir, 'secret.edge');
      await writeFile(path.join(dir, 'views', 'page.edge'), `@include('${secret}')`);

      const res = await render('page', {}, path.join(dir, 'views'));
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain('SECRET');
    } finally {
      await rm(dir, {recursive: true});
    }
  });
});

describe('errors', () => {
  test('names the template and the file when it does not exist', async () => {
    const res = await render('missing');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Template "missing" not found at ${path.join(views, 'missing.edge')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.edge');
    expect(await res.text()).toEndWith('leave out the .edge extension');
  });

  test('names the file and the line of a syntax error', async () => {
    const res = await render('syntax');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(`${path.join(views, 'syntax.edge')}:2: Missing token ")"`);
  });

  test('names the file and the line of a runtime error', async () => {
    const res = await render('runtime');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toStartWith(`${path.join(views, 'runtime.edge')}:2: `);
    // The reason comes from the JavaScript engine: only check it names the property.
    expect(text).toContain('name');
  });

  test('names the include that cannot be found and the file that uses it', async () => {
    const res = await render('missing-include');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `${path.join(views, 'missing-include.edge')}:2: Cannot resolve "${path.join(views, 'partials', 'nope.edge')}". Make sure the file exists`,
    );
  });

  test('names the file and the line of an error in an include', async () => {
    const res = await render('bad-include');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(`${path.join(views, 'partials', 'broken.edge')}:2: Missing token ")"`);
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-edge-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: EdgeRendererOptions) {
    const app = new Hono();
    app.use('*', edgeRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.edge'), "<p>\n@include('part')\n</p>");
    await writeFile(path.join(dir, 'part.edge'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'page.edge'), "<div>\n@include('part')\n</div>");
    await writeFile(path.join(dir, 'part.edge'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps compiled templates and their includes when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before\n</p>');
  });

  test('reads templates and their includes again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<div>after\n</div>');
  });
});
