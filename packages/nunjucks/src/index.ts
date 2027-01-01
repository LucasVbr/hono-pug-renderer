import type {MiddlewareHandler} from 'hono';
import nunjucks from 'nunjucks';
import {readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Nunjucks template.
     *
     * @param template - Template name, relative to the views directory, without the `.njk` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface NunjucksRendererOptions {
  /**
   * Keep compiled templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory that `extends`, `include` and `import` read from, such as `{% extends "layout.njk" %}`.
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
    const hint = template.endsWith('.njk') ? ': leave out the .njk extension' : '';
    throw new Error(`Template "${template}" not found at ${filepath}${hint}`, {
      cause: error,
    });
  }
}

/**
 * Middleware to render Nunjucks templates with `c.render()`.
 *
 * @param viewPath - Directory where the Nunjucks templates are located.
 * @param options - Renderer options.
 */
export function nunjucksRenderer(
    viewPath: string,
    options: NunjucksRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const compiled = new Map<string, nunjucks.Template>();

  // Nunjucks loads the templates that `extends`, `include` and `import` name,
  // and keeps them when `cache` is on.
  const loader = new nunjucks.FileSystemLoader(basedir, {noCache: !useCache});
  // Its own check only compares the start of the paths, so that
  // `../views-private/secret.njk` passes when basedir is `views`: check it here.
  const getSource = loader.getSource.bind(loader);
  loader.getSource = (name: string) => {
    if (!inside(basedir, path.resolve(basedir, name))) {
      throw new Error(`Template "${name}" is outside ${basedir}`);
    }
    return getSource(name);
  };
  const env = new nunjucks.Environment(loader, {autoescape: true});

  function load(template: string): nunjucks.Template {
    const filepath = path.resolve(root, `${template}.njk`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }

    const cached = compiled.get(filepath);
    if (cached) return cached;

    // The path lets Nunjucks name the file in errors and resolve `./` names.
    const page = new nunjucks.Template(read(template, filepath), env, filepath, true);
    if (useCache) compiled.set(filepath, page);
    return page;
  }

  // Without a callback, Nunjucks throws some errors later, out of any call,
  // such as a syntax error in an included template: that would stop the server.
  function render(template: string, locals: Record<string, unknown>): Promise<string> {
    const page = load(template);
    return new Promise((resolve, reject) => {
      page.render(locals, (error, html) => (error ? reject(error) : resolve(html ?? '')));
    });
  }

  return async (c, next) => {
    c.setRenderer(async (template: string, locals: Record<string, unknown> = {}) =>
      c.html(await render(template, locals)),
    );
    await next();
  };
}
