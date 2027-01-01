import type {MiddlewareHandler} from 'hono';
import {raw} from 'hono/html';
import type {HtmlEscapedString} from 'hono/utils/html';
import MarkdownIt, {type MarkdownIt as MarkdownItInstance} from 'markdown-it';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Markdown file.
     *
     * @param template - File name, relative to the views directory, without the `.md` extension.
     * @param locals - Variables given to the layout.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

type Html = string | HtmlEscapedString;

/**
 * Puts the HTML of a Markdown file in a page.
 *
 * @param content - HTML of the Markdown file, printed as is by Hono's `html` helper.
 * @param locals - Variables given to `c.render()`.
 */
export type MarkdownLayout = (
  content: HtmlEscapedString,
  locals: Record<string, unknown>,
) => Html | Promise<Html>;

export interface MarkdownRendererOptions {
  /**
   * Keep the HTML of Markdown files in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * The page around the HTML of each file. Without it, the response is the
   * HTML of the file alone.
   */
  layout?: MarkdownLayout;
  /**
   * The markdown-it instance that turns Markdown into HTML, with its options
   * and plugins. Defaults to `new MarkdownIt()`, which escapes HTML written in
   * the Markdown.
   */
  markdown?: MarkdownItInstance;
}

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

/**
 * Middleware to render Markdown files with `c.render()`.
 *
 * @param viewPath - Directory where the Markdown files are located.
 * @param options - Renderer options.
 */
export function markdownRenderer(
    viewPath: string,
    options: MarkdownRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const markdown = options.markdown ?? new MarkdownIt();
  const {layout} = options;
  const pages = new Map<string, string>();

  function toHtml(template: string): string {
    const filepath = path.resolve(root, `${template}.md`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }
    const cached = useCache ? pages.get(filepath) : undefined;
    if (cached !== undefined) return cached;

    if (!existsSync(filepath)) {
      const hint = template.endsWith('.md') ? ': leave out the .md extension' : '';
      throw new Error(`Template "${template}" not found at ${filepath}${hint}`);
    }
    const page = markdown.render(readFileSync(filepath, 'utf8'));
    if (useCache) pages.set(filepath, page);
    return page;
  }

  async function render(template: string, locals: Record<string, unknown>): Promise<string> {
    const content = toHtml(template);
    return layout ? String(await layout(raw(content), locals)) : content;
  }

  return async (c, next) => {
    c.setRenderer(async (template: string, locals: Record<string, unknown> = {}) =>
      c.html(await render(template, locals)),
    );
    await next();
  };
}
