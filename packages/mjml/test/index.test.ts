import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {mjmlRenderer, type MjmlRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: MjmlRendererOptions,
) {
  const app = new Hono();
  app.use('*', mjmlRenderer(viewPath, options));
  app.onError((error, c) => c.text(error.message, 500));
  app.get('/', (c) => c.render(template, locals));
  return app.request('/');
}

const mjmlBody = (inner: string) => `<mjml><mj-body>${inner}</mj-body></mjml>`;

describe('render', () => {
  test('returns the HTML of the email', async () => {
    const res = await render('index');
    const text = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(text).toStartWith('<!doctype html>');
    expect(text).toContain('Hello {{ name }}');
  });

  test('fills in the variables with the template option', async () => {
    const res = await render('index', {name: 'Ada'}, views, {
      template: (html, locals) => html.replace('{{ name }}', String(locals.name)),
    });
    const text = await res.text();
    expect(text).toContain('Hello Ada');
    expect(text).not.toContain('{{ name }}');
  });

  test('waits for a template option that returns a promise', async () => {
    const res = await render('index', {name: 'Ada'}, views, {
      template: async (html, locals) => html.replace('{{ name }}', String(locals.name)),
    });
    expect(await res.text()).toContain('Hello Ada');
  });

  test('refuses variables without the template option', async () => {
    const res = await render('index', {name: 'Ada'});
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('MJML has no variables');
  });

  test('includes templates from the views directory', async () => {
    expect(await (await render('include')).text()).toContain('Header');
  });

  test('reads includes relative to the template that includes them', async () => {
    expect(await (await render('users/show')).text()).toContain('Header');
  });

  test('reads includes from basedir', async () => {
    const res = await render('show', {}, path.join(views, 'users'), {basedir: views});
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Header');
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });

  test('refuses an include in a folder whose name starts like the views directory', async () => {
    const res = await render('leak');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).not.toContain('SECRET');
    expect(text).toBe(
        `Line 3 of ${path.join(views, 'leak.mjml')} (mj-include) — ` +
        `the file does not exist or is outside ${views}`,
    );
  });

  test('refuses an include given as an absolute path outside basedir', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'hono-mjml-'));
    try {
      await mkdir(path.join(dir, 'views'));
      const secret = path.join(dir, 'secret.mjml');
      await writeFile(secret, '<mj-section><mj-column><mj-text>SECRET</mj-text></mj-column></mj-section>');
      await writeFile(path.join(dir, 'views', 'page.mjml'), mjmlBody(`<mj-include path="${secret}" />`));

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
        `Template "missing" not found at ${path.join(views, 'missing.mjml')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.mjml');
    expect(await res.text()).toEndWith('leave out the .mjml extension');
  });

  test('names the file and the line of an invalid element', async () => {
    const res = await render('invalid');
    expect(res.status).toBe(500);
    expect(await res.text()).toStartWith(
        `Line 4 of ${path.join(views, 'invalid.mjml')} (mj-text) — mj-text cannot be used inside mj-section`,
    );
  });

  test('names the file and the line of an include that does not exist', async () => {
    const res = await render('missing-include');
    expect(res.status).toBe(500);
    expect(await res.text()).toStartWith(
        `Line 3 of ${path.join(views, 'missing-include.mjml')} (mj-include) — the file does not exist`,
    );
  });

  test('names the include of an error in an include, and where it is included', async () => {
    const res = await render('bad-include');
    expect(res.status).toBe(500);
    expect(await res.text()).toStartWith(
        `Line 2 of ${path.join(views, 'partials', 'broken.mjml')}, ` +
        `included at line 3 of file ${path.join(views, 'bad-include.mjml')} (mj-nope)`,
    );
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-mjml-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  const part = (text: string) =>
    `<mj-section><mj-column><mj-text>${text}</mj-text></mj-column></mj-section>`;

  async function renderTwice(options: MjmlRendererOptions) {
    const app = new Hono();
    app.use('*', mjmlRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.mjml'), mjmlBody('<mj-include path="part.mjml" />'));
    await writeFile(path.join(dir, 'part.mjml'), part('before'));
    await app.request('/');
    await writeFile(path.join(dir, 'page.mjml'), mjmlBody(`${part('page')}<mj-include path="part.mjml" />`));
    await writeFile(path.join(dir, 'part.mjml'), part('after'));
    return (await app.request('/')).text();
  }

  test('keeps the HTML of templates and their includes when enabled', async () => {
    const text = await renderTwice({cache: true});
    expect(text).toContain('before');
    expect(text).not.toContain('page');
  });

  test('reads templates and their includes again when disabled', async () => {
    const text = await renderTwice({cache: false});
    expect(text).toContain('after');
    expect(text).toContain('page');
  });
});
