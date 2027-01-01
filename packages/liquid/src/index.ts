import type {MiddlewareHandler} from 'hono';
import {Liquid, type Template} from 'liquidjs';
import {readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Liquid template.
     *
     * @param template - Template name, relative to the views directory, without the `.liquid` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface LiquidRendererOptions {
  /**
   * Keep parsed templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory that `layout`, `render` and `include` read from, such as `{% layout "layout" %}`.
   * Defaults to the views directory.
   */
  basedir?: string;
}

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

function read(template: string, filepath: string): string {
  try {
    return readFileSync(filepath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const hint = template.endsWith('.liquid') ? ': leave out the .liquid extension' : '';
    throw new Error(`Template "${template}" not found at ${filepath}${hint}`, {
      cause: error,
    });
  }
}

/**
 * Middleware to render Liquid templates with `c.render()`.
 *
 * @param viewPath - Directory where the Liquid templates are located.
 * @param options - Renderer options.
 */
export function liquidRenderer(
    viewPath: string,
    options: LiquidRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const pages = new Map<string, Template[]>();

  // Liquid reads the templates that `layout`, `render` and `include` name, and
  // refuses any outside basedir. By default it neither escapes HTML nor
  // complains about an unknown filter: turn both on, as in the other renderers.
  const engine = new Liquid({
    root: basedir,
    extname: '.liquid',
    cache: useCache,
    outputEscape: 'escape',
    strictFilters: true,
  });

  function load(template: string): Template[] {
    const filepath = path.resolve(root, `${template}.liquid`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }

    const cached = pages.get(filepath);
    if (cached) return cached;

    // The path lets Liquid name the file in errors and resolve `./` names.
    const page = engine.parse(read(template, filepath), filepath);
    if (useCache) pages.set(filepath, page);
    return page;
  }

  return async (c, next) => {
    c.setRenderer(async (template: string, locals: Record<string, unknown> = {}) =>
      c.html(await engine.render(load(template), locals)),
    );
    await next();
  };
}
