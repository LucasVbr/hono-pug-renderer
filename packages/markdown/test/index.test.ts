import {afterEach, beforeEach, describe, expect, test} from 'bun:test';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Hono} from 'hono';
import {html} from 'hono/html';
import MarkdownIt from 'markdown-it';
import {markdownRenderer, type MarkdownRendererOptions} from '../src';

const views = path.join(import.meta.dir, 'views');

function render(
    template: string,
    locals?: Record<string, unknown>,
    options?: MarkdownRendererOptions,
    viewPath = views,
) {
  const app = new Hono();
  app.use('*', markdownRenderer(viewPath, options));
  app.onError((error, c) => c.text(error.message, 500));
  app.get('/', (c) => c.render(template, locals));
  return app.request('/');
}

describe('render', () => {
  test('returns the HTML of the Markdown file', async () => {
    const res = await render('index');

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(await res.text()).toBe('<h1>Hello</h1>\n<p>Some <em>text</em>.</p>\n');
  });

  test('escapes HTML written in the Markdown', async () => {
    const res = await render('html');
    expect(await res.text()).toBe('<p>Before &lt;script&gt;alert(1)&lt;/script&gt; after</p>\n');
  });

  test('does not link to javascript: URLs', async () => {
    const text = await (await render('links')).text();
    expect(text).not.toContain('href="javascript:');
    expect(text).toContain('<a href="https://hono.dev">ok</a>');
  });

  test('uses the markdown-it instance it is given', async () => {
    const res = await render('html', {}, {markdown: new MarkdownIt({html: true})});
    expect(await res.text()).toBe('<p>Before <script>alert(1)</script> after</p>\n');
  });

  test('renders a file from a subfolder', async () => {
    const res = await render('posts/first');
    expect(await res.text()).toBe('<h1>First post</h1>\n');
  });

  test('puts the HTML in the layout, with the variables escaped', async () => {
    const res = await render('posts/first', {title: '<Post>'}, {
      layout: (content, {title}) => html`<title>${title}</title><main>${content}</main>`,
    });
    expect(await res.text()).toBe('<title>&lt;Post&gt;</title><main><h1>First post</h1>\n</main>');
  });

  test('waits for a layout that returns a promise', async () => {
    const res = await render('posts/first', {}, {
      layout: async (content) => `<main>${content}</main>`,
    });
    expect(await res.text()).toBe('<main><h1>First post</h1>\n</main>');
  });

  test('refuses a file outside the views directory', async () => {
    const res = await render('../outside');
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('outside the views directory');
  });
});

describe('errors', () => {
  test('names the file when it does not exist', async () => {
    const res = await render('missing');
    expect(res.status).toBe(500);
    expect(await res.text()).toBe(
        `Template "missing" not found at ${path.join(views, 'missing.md')}`,
    );
  });

  test('explains that the name has no extension', async () => {
    const res = await render('index.md');
    expect(await res.text()).toEndWith('leave out the .md extension');
  });

  test('passes on an error of the layout', async () => {
    const res = await render('index', {}, {
      layout: () => {
        throw new Error('layout failed');
      },
    });
    expect(res.status).toBe(500);
    expect(await res.text()).toBe('layout failed');
  });
});

describe('cache', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'hono-markdown-'));
  });
  afterEach(() => rm(dir, {recursive: true}));

  async function renderTwice(options: MarkdownRendererOptions) {
    const app = new Hono();
    app.use('*', markdownRenderer(dir, options));
    app.get('/', (c) => c.render('page'));

    await writeFile(path.join(dir, 'page.md'), 'before');
    await app.request('/');
    await writeFile(path.join(dir, 'page.md'), 'after');
    return (await app.request('/')).text();
  }

  test('keeps the HTML of files when enabled', async () => {
    expect(await renderTwice({cache: true})).toBe('<p>before</p>\n');
  });

  test('reads files again when disabled', async () => {
    expect(await renderTwice({cache: false})).toBe('<p>after</p>\n');
  });
});
