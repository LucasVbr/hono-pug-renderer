import type {MiddlewareHandler} from 'hono';
import {Edge, EdgeError} from 'edge.js';
import {existsSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders an Edge template.
     *
     * @param template - Template name, relative to the views directory, without the `.edge` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface EdgeRendererOptions {
  /**
   * Keep compiled templates, includes and components in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory that `@include` and `@component` read from, such as `@include('partials/header')`,
   * and whose `components` folder gives components their tag, such as `@!card()`.
   * Defaults to the views directory.
   */
  basedir?: string;
}

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

/**
 * Middleware to render Edge templates with `c.render()`.
 *
 * @param viewPath - Directory where the Edge templates are located.
 * @param options - Renderer options.
 */
export function edgeRenderer(
    viewPath: string,
    options: EdgeRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';

  const edge = Edge.create({cache: useCache});
  edge.mount(basedir);

  // Every template Edge reads goes through the loader. Edge follows `..` and
  // absolute paths, including to a folder whose name starts like basedir, such
  // as `../views-private`: only let it read inside the views directory and
  // basedir. And Edge compiles includes again on every render, even with
  // `cache` on: keep what it read, so that includes are cached too.
  const allowed = basedir === root ? root : `${root} and ${basedir}`;
  const sources = new Map<string, ReturnType<typeof edge.loader.resolve>>();
  const resolve = edge.loader.resolve.bind(edge.loader);
  edge.loader.resolve = (templatePath) => {
    const file = path.resolve(templatePath);
    if (!inside(root, file) && !inside(basedir, file)) {
      throw new Error(`Template "${templatePath}" is outside ${allowed}`);
    }
    const cached = sources.get(file);
    if (cached) return cached;
    const template = resolve(file);
    if (useCache) sources.set(file, template);
    return template;
  };

  async function render(template: string, locals: Record<string, unknown>): Promise<string> {
    const filepath = path.resolve(root, `${template}.edge`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }
    if (!existsSync(filepath)) {
      const hint = template.endsWith('.edge') ? ': leave out the .edge extension' : '';
      throw new Error(`Template "${template}" not found at ${filepath}${hint}`);
    }

    try {
      return await edge.render(filepath, locals);
    } catch (error) {
      // Edge knows the file and the line of an error, but leaves them out of the message.
      if (!(error instanceof EdgeError)) throw error;
      throw new Error(`${error.filename}:${error.line}: ${error.message}`, {cause: error});
    }
  }

  return async (c, next) => {
    c.setRenderer(async (template: string, locals: Record<string, unknown> = {}) =>
      c.html(await render(template, locals)),
    );
    await next();
  };
}
