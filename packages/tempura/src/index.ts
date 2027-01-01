import type {MiddlewareHandler} from 'hono';
import {compile, type Blocks} from 'tempura';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Tempura template.
     *
     * @param template - Template name, relative to the views directory, without the `.hbs` extension.
     * @param locals - Variables available in the template.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

export interface TempuraRendererOptions {
  /**
   * Keep compiled templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory that partials are read from, such as `{{#partials/header}}`.
   * Defaults to the views directory.
   */
  basedir?: string;
}

type Render = (data: Record<string, unknown>, blocks: Blocks) => string;

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

// Tempura turns each variable into a JavaScript variable: leave out the names
// that cannot be one, such as `data-id` or `class`, and its own, which start with `$$`.
const names = new Map<string, boolean>();
function isName(key: string): boolean {
  let valid = names.get(key);
  if (valid === undefined) {
    valid = /^[A-Za-z_$][\w$]*$/.test(key) && !key.startsWith('$$');
    if (valid) {
      try {
        new Function(`var ${key};`);
      } catch {
        valid = false;
      }
    }
    names.set(key, valid);
  }
  return valid;
}

// Tempura checks block names when it compiles a template: accept them all
// then, and give the real blocks when rendering it.
const anyBlock: Blocks = new Proxy({}, {has: (_, name) => typeof name === 'string'});

/** An error that already names its template. */
class TemplateError extends Error {}

function fail(file: string, error: unknown): never {
  if (error instanceof TemplateError) throw error;
  const message = error instanceof Error ? error.message : String(error);
  throw new TemplateError(`${file}: ${message}`, {cause: error});
}

/**
 * Middleware to render Tempura templates with `c.render()`.
 *
 * @param viewPath - Directory where the Tempura templates are located.
 * @param options - Renderer options.
 */
export function tempuraRenderer(
    viewPath: string,
    options: TempuraRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const allowed = basedir === root ? root : `${root} and ${basedir}`;
  const compiled = new Map<string, Render>();

  // Tempura declares a template's variables when it compiles it: compile it
  // once for each set of variable names it is rendered with.
  function load(file: string, props: string[]): Render {
    const key = `${file}\0${props.join(',')}`;
    let render = useCache ? compiled.get(key) : undefined;
    if (!render) {
      try {
        render = compile(readFileSync(file, 'utf8'), {props, blocks: anyBlock}) as Render;
      } catch (error) {
        fail(file, error);
      }
      if (useCache) compiled.set(key, render);
    }
    return render;
  }

  function run(file: string, data: Record<string, unknown>): string {
    const props = Object.keys(data).filter(isName).sort();
    const render = load(file, props);
    try {
      return render(data, partials(file));
    } catch (error) {
      fail(file, error);
    }
  }

  // Tempura has no includes, but calls a block such as `{{#partials/header}}`
  // by its name: every block that is not one of its own renders the template
  // of that name from basedir, with the block's arguments as variables.
  function partials(from: string): Blocks {
    return new Proxy({}, {
      has: (_, name) => typeof name === 'string',
      get: (_, name) => {
        if (typeof name !== 'string') return undefined;
        return (args: Record<string, unknown> = {}) => {
          const file = path.resolve(basedir, `${name}.hbs`);
          if (!inside(root, file) && !inside(basedir, file)) {
            fail(from, new Error(`Partial "${name}" is outside ${allowed}`));
          }
          if (!existsSync(file)) {
            fail(from, new Error(`Partial "${name}" not found at ${file}`));
          }
          return run(file, args);
        };
      },
    });
  }

  function render(template: string, locals: Record<string, unknown>): string {
    const filepath = path.resolve(root, `${template}.hbs`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }
    if (!existsSync(filepath)) {
      const hint = template.endsWith('.hbs') ? ': leave out the .hbs extension' : '';
      throw new Error(`Template "${template}" not found at ${filepath}${hint}`);
    }
    return run(filepath, locals);
  }

  return async (c, next) => {
    c.setRenderer((template: string, locals: Record<string, unknown> = {}) =>
      c.html(render(template, locals)),
    );
    await next();
  };
}
