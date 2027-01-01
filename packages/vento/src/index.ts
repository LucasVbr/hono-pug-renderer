import type {MiddlewareHandler} from 'hono';
import type {Environment, Loader} from 'ventojs/core/environment.js';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Vento template.
     *
     * @param template - Template name, relative to the views directory, without the `.vto` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface VentoRendererOptions {
  /**
   * Keep compiled templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory that `include` and `layout` read from, such as `{{ layout "layout.vto" }}`.
   * Defaults to the views directory.
   */
  basedir?: string;
}

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

// Vento is only published as an ES module, which `require()` cannot load:
// import it the first time a page is rendered, from CommonJS too.
let vento: Promise<typeof import('ventojs')> | undefined;

/** What Vento knows about an error: `position` is in `source`. */
interface ErrorContext {
  message: string;
  file?: string;
  source?: string;
  position?: number;
}

function hasContext(error: unknown): error is Error & {getContext(): Promise<ErrorContext | undefined>} {
  return error instanceof Error && typeof (error as {getContext?: unknown}).getContext === 'function';
}

/**
 * Middleware to render Vento templates with `c.render()`.
 *
 * @param viewPath - Directory where the Vento templates are located.
 * @param options - Renderer options.
 */
export function ventoRenderer(
    viewPath: string,
    options: VentoRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const allowed = basedir === root ? root : `${root} and ${basedir}`;

  // The file loader of Vento follows `..`, and takes any path that starts like
  // basedir, such as `../views-private`, as inside it: this one only reads
  // inside the views directory and basedir.
  const loader: Loader = {
    resolve: (from, file) => {
      if (path.isAbsolute(file)) return file;
      if (file.startsWith('.')) return path.join(path.dirname(from), file);
      return path.join(basedir, file);
    },
    load: async (file) => {
      const resolved = path.resolve(file);
      if (!inside(root, resolved) && !inside(basedir, resolved)) {
        throw new Error(`Template "${file}" is outside ${allowed}`);
      }
      return {source: await readFile(resolved, 'utf8')};
    },
  };

  let env: Promise<Environment> | undefined;
  function environment() {
    // Vento alone does not escape HTML.
    env ??= (vento ??= import('ventojs')).then(({default: create}) =>
      create({includes: loader, autoescape: true}),
    );
    return env;
  }

  async function render(template: string, locals: Record<string, unknown>): Promise<string> {
    const filepath = path.resolve(root, `${template}.vto`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }
    if (!existsSync(filepath)) {
      const hint = template.endsWith('.vto') ? ': leave out the .vto extension' : '';
      throw new Error(`Template "${template}" not found at ${filepath}${hint}`);
    }

    const vento = await environment();
    // Vento always keeps compiled templates: forget them when `cache` is off.
    if (!useCache) vento.cache.clear();

    try {
      return (await vento.run(filepath, locals)).content;
    } catch (error) {
      // Vento knows where an error happened, but leaves it out of the message.
      // Its own line is in the compiled code: count the one in the template.
      if (!hasContext(error)) throw error;
      const context = await error.getContext();
      if (!context?.file) throw error;
      const {file, source, position} = context;
      const line = source !== undefined && position !== undefined ?
        `:${source.slice(0, position).split('\n').length}` :
        '';
      throw new Error(`${file}${line}: ${context.message}`, {cause: error});
    }
  }

  return async (c, next) => {
    c.setRenderer(async (template: string, locals: Record<string, unknown> = {}) =>
      c.html(await render(template, locals)),
    );
    await next();
  };
}
