import type {MiddlewareHandler} from 'hono';
import {compile, type compileTemplate} from 'pug';
import {readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Pug template.
     *
     * @param template - Template name, relative to the views directory, without the `.pug` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface PugRendererOptions {
  /**
   * Keep compiled templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Root directory of absolute includes, such as `include /partials/header`.
   * Defaults to the views directory.
   */
  basedir?: string;
}

function read(template: string, filename: string): string {
  try {
    return readFileSync(filename, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const hint = template.endsWith('.pug') ? ': leave out the .pug extension' : '';
    throw new Error(`Template "${template}" not found at ${filename}${hint}`, {
      cause: error,
    });
  }
}

/**
 * Middleware to render Pug templates with `c.render()`.
 *
 * @param viewPath - Directory where the Pug templates are located.
 * @param options - Renderer options.
 */
export function pugRenderer(
    viewPath: string,
    options: PugRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const compiled = new Map<string, compileTemplate>();

  function load(template: string): compileTemplate {
    const filename = path.resolve(root, `${template}.pug`);

    if (!filename.startsWith(root.endsWith(path.sep) ? root : root + path.sep)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }

    const cached = compiled.get(filename);
    if (cached) return cached;

    // Locals are never passed here: Pug would read them as compiler options.
    // Pug reads the included templates while compiling: they are cached with it.
    const render = compile(read(template, filename), {filename, basedir});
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
