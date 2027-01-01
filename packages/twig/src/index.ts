import type {MiddlewareHandler} from 'hono';
import {
  createSynchronousEnvironment,
  createSynchronousFilesystemLoader,
  type TwingSynchronousCache,
} from 'twing';
import {existsSync, readFileSync, statSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Twig template.
     *
     * @param template - Template name, relative to the views directory, without the `.twig` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface TwigRendererOptions {
  /**
   * Keep compiled templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory that `extends`, `include`, `embed` and `import` read from, such as `{% extends "layout.twig" %}`.
   * Defaults to the views directory.
   */
  basedir?: string;
}

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

/** Keeps compiled templates for as long as the app runs: Twing never sees them as stale. */
function memoryCache(): TwingSynchronousCache {
  const templates = new Map<string, Parameters<TwingSynchronousCache['write']>[1]>();
  return {
    write: (key, content) => void templates.set(key, content),
    load: (key) => templates.get(key) ?? null,
    getTimestamp: (key) => (templates.has(key) ? Infinity : 0),
  };
}

/**
 * Middleware to render Twig templates with `c.render()`.
 *
 * @param viewPath - Directory where the Twig templates are located.
 * @param options - Renderer options.
 */
export function twigRenderer(
    viewPath: string,
    options: TwigRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';

  // Twing follows `..` and absolute paths in `include` and `extends`, including
  // to a folder whose name starts like basedir, such as `../views-private`:
  // only let it read inside the views directory and basedir. It then reports
  // the template as not found, with the file and the line that name it.
  const allowed = (file: string) => {
    const resolved = path.resolve(file);
    return inside(root, resolved) || inside(basedir, resolved);
  };
  const loader = createSynchronousFilesystemLoader({
    statSync: (file) => (allowed(file) ? (statSync(file, {throwIfNoEntry: false}) ?? null) : null),
    readFileSync: (file) => (allowed(file) ? readFileSync(file) : null),
  });
  loader.addPath(basedir);

  // Twing alone neither escapes HTML nor keeps templates between renders.
  const env = createSynchronousEnvironment(loader, {
    autoEscapingStrategy: 'html',
    ...(useCache && {cache: memoryCache()}),
  });

  function render(template: string, locals: Record<string, unknown>): string {
    const filepath = path.resolve(root, `${template}.twig`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }
    if (!existsSync(filepath)) {
      const hint = template.endsWith('.twig') ? ': leave out the .twig extension' : '';
      throw new Error(`Template "${template}" not found at ${filepath}${hint}`);
    }

    // The full path lets Twing name the file in errors and resolve `./` names.
    return env.render(filepath, locals);
  }

  return async (c, next) => {
    c.setRenderer((template: string, locals: Record<string, unknown> = {}) =>
        c.html(render(template, locals)),
    );
    await next();
  };
}
