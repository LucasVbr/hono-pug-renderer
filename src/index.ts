import type {MiddlewareHandler} from 'hono';
import Mustache from 'mustache';
import {readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Mustache template.
     *
     * @param template - Template name, relative to the views directory, without the `.mustache` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface MustacheRendererOptions {
  /**
   * Keep templates and partials in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory of partials: `{{> partials/header}}` loads `partials/header.mustache` from it.
   * Defaults to the views directory.
   */
  basedir?: string;
}

/** An error that already names its file. */
class TemplateError extends Error {}

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

function read(kind: string, name: string, filepath: string): string {
  try {
    return readFileSync(filepath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const hint = name.endsWith('.mustache') ? ': leave out the .mustache extension' : '';
    throw new TemplateError(`${kind} "${name}" not found at ${filepath}${hint}`, {
      cause: error,
    });
  }
}

/**
 * Checks the syntax of a template. Mustache gives the position of an error
 * as a number of characters, such as `Unclosed tag at 8`: add the file and the line.
 */
function parse(source: string, filepath: string): void {
  try {
    Mustache.parse(source);
  } catch (error) {
    // Mustache reports syntax errors as plain errors: leave any other one alone.
    if (!(error instanceof Error) || error.constructor !== Error) throw error;
    const position = /at (\d+)$/.exec(error.message);
    const line = position ? `:${source.slice(0, Number(position[1])).split('\n').length}` : '';
    throw new TemplateError(`${filepath}${line}: ${error.message}`, {cause: error});
  }
}

/**
 * Middleware to render Mustache templates with `c.render()`.
 *
 * @param viewPath - Directory where the Mustache templates are located.
 * @param options - Renderer options.
 */
export function mustacheRenderer(
    viewPath: string,
    options: MustacheRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const sources = new Map<string, string>();

  function load(kind: string, name: string, dir: string): string {
    const filepath = path.resolve(dir, `${name}.mustache`);
    if (!inside(dir, filepath)) {
      throw new TemplateError(
          kind === 'Template' ?
            `Template "${name}" is outside the views directory` :
            `Partial "${name}" is outside ${dir}`,
      );
    }

    const cached = sources.get(filepath);
    if (cached !== undefined) return cached;

    const source = read(kind, name, filepath);
    parse(source, filepath);
    if (useCache) sources.set(filepath, source);
    return source;
  }

  function render(template: string, locals: Record<string, unknown>): string {
    const source = load('Template', template, root);
    const filepath = path.resolve(root, `${template}.mustache`);

    // Mustache asks for each partial by name when it meets it, and would print
    // nothing for a partial it doesn't get: load it, or fail.
    const partial = (name: string) => load('Partial', name, basedir);

    try {
      return Mustache.render(source, locals, partial);
    } catch (error) {
      if (error instanceof TemplateError) throw error;
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`${message} (while rendering ${filepath})`, {cause: error});
    }
  }

  return async (c, next) => {
    c.setRenderer((template: string, locals: Record<string, unknown> = {}) =>
        c.html(render(template, locals)),
    );
    await next();
  };
}
