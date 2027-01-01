import type {MiddlewareHandler} from 'hono';
import {Eta, EtaParseError} from 'eta';
import {readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders an Eta template.
     *
     * @param template - Template name, relative to the views directory, without the `.eta` extension.
     * @param locals - Variables available in the template as `it`.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface EtaRendererOptions {
  /**
   * Keep compiled templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Root directory of absolute includes and layouts, such as `include('/partials/header')`.
   * Defaults to the views directory.
   */
  basedir?: string;
}

type Template = ReturnType<Eta['compile']>;

function read(template: string, filepath: string): string {
  try {
    return readFileSync(filepath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const hint = template.endsWith('.eta') ? ': leave out the .eta extension' : '';
    throw new Error(`Template "${template}" not found at ${filepath}${hint}`, {
      cause: error,
    });
  }
}

/**
 * Middleware to render Eta templates with `c.render()`.
 *
 * @param viewPath - Directory where the Eta templates are located.
 * @param options - Renderer options.
 */
export function etaRenderer(
    viewPath: string,
    options: EtaRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const compiled = new Map<string, Template>();

  // Eta loads includes and layouts by itself, from `views`, and keeps them
  // when `cache` is on. `debug` adds the file and the line to runtime errors.
  const eta = new Eta({
    views: path.resolve(options.basedir ?? root),
    cache: useCache,
    debug: true,
  });

  // A syntax error from Eta prints the generated code but not the file:
  // name the file and keep only the reason.
  const compile = eta.compile;
  eta.compile = function (source, compileOptions) {
    try {
      return compile.call(this, source, compileOptions);
    } catch (error) {
      if (!(error instanceof EtaParseError)) throw error;
      const [title, , reason] = error.message.split('\n');
      if (title !== 'Bad template syntax' || !reason) throw error;
      throw new EtaParseError(
          `Bad template syntax in ${compileOptions?.filepath}: ${reason}`,
      );
    }
  };

  function load(template: string): [Template, string] {
    const filepath = path.resolve(root, `${template}.eta`);

    if (!filepath.startsWith(root.endsWith(path.sep) ? root : root + path.sep)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }

    const cached = compiled.get(filepath);
    if (cached) return [cached, filepath];

    const render = eta.compile(read(template, filepath), {filepath});
    if (useCache) compiled.set(filepath, render);
    return [render, filepath];
  }

  return async (c, next) => {
    c.setRenderer((template: string, locals: Record<string, unknown> = {}) => {
      const [render, filepath] = load(template);
      // `filepath` lets Eta resolve relative includes and name the file in errors.
      return c.html(render.call(eta, locals, {filepath}));
    });
    await next();
  };
}
