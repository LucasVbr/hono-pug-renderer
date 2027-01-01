import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {twigRenderer, type TwigRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: TwigRendererOptions,
) {
  const app = new Hono();
  app.use('*', twigRenderer(viewPath, options));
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
    // Twing alone prints <script> as is.
    const res = await render('index', {title: '<script>'});
    expect(await res.text()).toContain('<h1>&lt;script&gt;</h1>');
  });

  test('prints HTML as is with the raw filter', async () => {
    const res = await render('raw', {html: '<b>bold</b>'});
    expect(await res.text()).toBe('<p><b>bold</b></p>');
  });

  test('does not read variables as Twing options', async () => {
    const res = await render('options', {autoEscapingStrategy: 'a', cache: 'yes'});
    expect(await res.text()).toBe('<p>a</p><p>yes</p>');
  });

  test('includes templates from the views directory', async () => {
    const res = await render('include', {name: 'Ada'});
    expect(await res.text()).toBe('<header>Hi Ada</header>');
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
    expect(text).toContain('Unable to find template "../views-private/secret.twig"');
  });

  test('refuses an include given as an absolute path outside basedir', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'hono-twig-'));
    try {
      await mkdir(path.join(dir, 'views'));
      await writeFile(path.join(dir, 'secret.twig'), 'SECRET');
      const secret = path.join(dir, 'secret.twig');
      await writeFile(path.join(dir, 'views', 'page.twig'), `{% include "${secret}" %}`);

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
        `Template "missing" not found at ${path.join(views, 'missing.twig')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.twig');
    expect(await res.text()).toEndWith('leave out the .twig extension');
  });

  test('names the file and the line of a syntax error', async () => {
    const res = await render('syntax');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain(`in "${path.join(views, 'syntax.twig')}" at line 3`);
  });

  test('refuses an unknown filter, naming the file and the line', async () => {
    const res = await render('filter', {title: 'a'});
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain('Unknown filter "nofilter"');
    expect(text).toContain(`in "${path.join(views, 'filter.twig')}" at line 2`);
  });

  test('names the include that cannot be found and the file that uses it', async () => {
    const res = await render('missing-include');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain('Unable to find template "partials/nope.twig"');
    expect(text).toContain(`in "${path.join(views, 'missing-include.twig')}" at line 2`);
  });

  test('names the file and the line of an error in an include', async () => {
    const res = await render('bad-include');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toContain(`in "${path.join(views, 'partials', 'broken.twig')}" at line 2`);
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-twig-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: TwigRendererOptions) {
    const app = new Hono();
    app.use('*', twigRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.twig'), '<p>{% include "part.twig" %}</p>');
    await writeFile(path.join(dir, 'part.twig'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'page.twig'), '<div>{% include "part.twig" %}</div>');
    await writeFile(path.join(dir, 'part.twig'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps compiled templates and their includes when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads templates and their includes again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<div>after</div>');
  });
});
