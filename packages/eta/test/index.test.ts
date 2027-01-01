import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {etaRenderer, type EtaRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    viewPath = views,
    options?: EtaRendererOptions,
) {
  const app = new Hono();
  app.use('*', etaRenderer(viewPath, options));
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

  test('prints a missing variable as undefined, unless it has a default', async () => {
    const res = await render('index');
    expect(await res.text()).toBe('<h1>undefined</h1><p></p>');
  });

  test('escapes HTML in variables', async () => {
    const res = await render('index', {title: '<script>'});
    expect(await res.text()).toContain('<h1>&lt;script&gt;</h1>');
  });

  test('does not read variables as Eta options', async () => {
    const res = await render('options', {filepath: 'a.txt', cache: 'yes'});
    expect(await res.text()).toBe('<p>a.txt</p><p>yes</p>');
  });

  test('resolves absolute includes from the views directory', async () => {
    expect(await (await render('include')).text()).toBe('<header>Hi</header>');
  });

  test('renders a page inside its layout', async () => {
    const res = await render('page', {title: 'Hello'});
    expect(await res.text()).toBe('<main><p>Hello</p></main>');
  });

  test('renders a template from a subfolder, with includes relative to it', async () => {
    const res = await render('users/show', {name: 'Ada'});
    expect(await res.text()).toBe('<p>Ada</p><b>badge</b>');
  });

  test('resolves absolute includes and layouts from basedir', async () => {
    const res = await render('home', {}, path.join(views, 'users'), {basedir: views});
    expect(await res.text()).toBe('<main><header>Hi</header></main>');
  });

  test('refuses a template outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });
});

describe('errors', () => {
  test('names the template and the file when it does not exist', async () => {
    const res = await render('missing');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Template "missing" not found at ${path.join(views, 'missing.eta')}`,
    );
  });

  test('explains that the template name has no extension', async () => {
    const res = await render('index.eta');
    expect(await res.text()).toEndWith('leave out the .eta extension');
  });

  test('names the file of a syntax error, without the generated code', async () => {
    const res = await render('syntax');
    const text = await res.text();
    expect(res.status).toBe(500);
    // The reason comes from the JavaScript engine, so only its place is checked.
    expect(text).toMatch(
        new RegExp(`^Bad template syntax in ${RegExp.escape(path.join(views, 'syntax.eta'))}: \\S`),
    );
    expect(text).not.toContain('\n');
  });

  test('names the file and the line of a runtime error', async () => {
    const res = await render('runtime');
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(text).toStartWith(`${path.join(views, 'runtime.eta')}:2`);
    expect(text).toContain('>> 2| <%= it.user.name %>');
  });

  test('names the include that cannot be found', async () => {
    const res = await render('missing-include');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain(
        `Could not find template: ${path.join(views, 'partials', 'nope.eta')}`,
    );
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-eta-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: EtaRendererOptions) {
    const app = new Hono();
    app.use('*', etaRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.eta'), "<p><%~ include('part') %></p>");
    await writeFile(path.join(dir, 'part.eta'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'part.eta'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps compiled templates and their includes when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>');
  });

  test('reads templates and their includes again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<p>after</p>');
  });
});
