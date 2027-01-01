import type {MiddlewareHandler} from 'hono';
import ejs, {type TemplateFunction} from 'ejs';
import {readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders an EJS template.
     *
     * @param template - Template name, relative to the views directory, without the `.ejs` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface EjsRendererOptions {
  /**
   * Keep compiled templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Root directory of absolute includes, such as `include('/partials/header')`.
   * Defaults to the views directory.
   */
  basedir?: string;
}

function read(template: string, filename: string): string {
  try {
    return readFileSync(filename, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const hint = template.endsWith('.ejs') ? ': leave out the .ejs extension' : '';
    throw new Error(`Template "${template}" not found at ${filename}${hint}`, {
      cause: error,
    });
  }
}

/**
 * Middleware to render EJS templates with `c.render()`.
 *
 * @param viewPath - Directory where the EJS templates are located.
 * @param options - Renderer options.
 */
export function ejsRenderer(
    viewPath: string,
    options: EjsRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const compiled = new Map<string, TemplateFunction>();

  function load(template: string): TemplateFunction {
    const filename = path.resolve(root, `${template}.ejs`);

    if (!filename.startsWith(root.endsWith(path.sep) ? root : root + path.sep)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }

    const cached = compiled.get(filename);
    if (cached) return cached;

    // Locals are never passed here: EJS would read them as compiler options.
    // `cache` is for the included templates, which EJS loads by itself.
    const render = ejs.compile(read(template, filename), {
      filename,
      root: basedir,
      cache: useCache,
    });
    if (useCache) compiled.set(filename, render);
    return render;
  }

  return async (c, next) => {
    c.setRenderer((template: string, locals: Record<string, unknown> = {}) =>
        c.html(load(template)(locals)),
    );
    await next();
  };
}
