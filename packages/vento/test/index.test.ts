import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {ventoRenderer, type VentoRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: VentoRendererOptions,
) {
  const app = new Hono();
  app.use('*', ventoRenderer(viewPath, options));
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
    // Vento alone prints <script> as is.
    const res = await render('index', {title: '<script>'});
    expect(await res.text()).toContain('<h1>&lt;script&gt;</h1>');
  });

  test('prints HTML as is with the safe filter', async () => {
    const res = await render('raw', {html: '<b>bold</b>'});
    expect(await res.text()).toBe('<p><b>bold</b></p>');
  });

  test('does not read variables as Vento options', async () => {
    const res = await render('options', {includes: 'a', cache: 'yes'});
    expect(await res.text()).toBe('<p>a</p><p>yes</p>');
  });

  test('includes templates from the views directory', async () => {
    const res = await render('include', {name: 'Ada'});
    expect(await res.text()).toBe('<header>Hi Ada</header>');
  });

  test('renders a page inside its layout', async () => {
    const res = await render('page', {title: 'Hello'});
    expect(await res.text()).toBe('<main><p>Hello</p></main>');
  });

  test('renders a template from a subfolder, with includes relative to it', async () => {
    const res = await render('users/show', {name: 'Ada'});
    expect(await res.text()).toBe('<p>Ada</p><b>badge</b>');
  });

  test('reads layouts and includes from basedir', async () => {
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

  test('refuses an include in a folder whose name starts like basedir', async () => {
    const res = await render('leak');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain('SECRET');
    expect(text).toContain(`is outside ${views}`);
  });

  test('refuses an include given as an absolute path outside basedir', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'hono-vento-'));
    try {
      await mkdir(path.join(dir, 'views'));
      await writeFile(path.join(dir, 'secret.vto'), 'SECRET');
      const secret = path.join(dir, 'secret.vto');
      await writeFile(path.join(dir, 'views', 'page.vto'), `{{ include "${secret}" }}`);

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
        `Template "missing" not found at ${path.join(views, 'missing.vto')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.vto');
    expect(await res.text()).toEndWith('leave out the .vto extension');
  });

  test('names the file and the line of a syntax error', async () => {
    const res = await render('syntax');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `${path.join(views, 'syntax.vto')}:2: Missing closing tag ("/if" tag is expected)`,
    );
  });

  test('names the file and the line of a runtime error', async () => {
    const res = await render('runtime');
    const text = await res.text();
    expect(res.status).toBe(500);
    // Vento gives the line in its compiled code: the renderer finds the one in the template.
    expect(text).toStartWith(`${path.join(views, 'runtime.vto')}:2: `);
    // The reason comes from the JavaScript engine: only check it names the property.
    expect(text).toContain('name');
  });

  test('refuses an unknown filter, naming the file and the line', async () => {
    const res = await render('filter', {title: 'a'});
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toStartWith(`${path.join(views, 'filter.vto')}:2: `);
    expect(text).toContain('"nofilter" is not a function');
  });

  test('names the include that cannot be found and the file that uses it', async () => {
    const res = await render('missing-include');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toStartWith(`${path.join(views, 'missing-include.vto')}:2: `);
    expect(text).toContain(path.join(views, 'partials', 'nope.vto'));
  });

  test('names the file and the line of an error in an include', async () => {
    const res = await render('bad-include');
    expect(res.status).toBe(500);
    expect(await res.text()).toStartWith(`${path.join(views, 'partials', 'broken.vto')}:2: `);
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-vento-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: VentoRendererOptions) {
    const app = new Hono();
    app.use('*', ventoRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.vto'), '<p>{{ include "part.vto" }}</p>');
    await writeFile(path.join(dir, 'part.vto'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'page.vto'), '<div>{{ include "part.vto" }}</div>');
    await writeFile(path.join(dir, 'part.vto'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps compiled templates and their includes when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads templates and their includes again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<div>after</div>');
  });
});
