import type {MiddlewareHandler} from 'hono';
import Handlebars from 'handlebars';
import {readFileSync} from 'node:fs';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders a Handlebars template.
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

export interface HandlebarsRendererOptions {
  /**
   * Keep compiled templates and partials in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory of partials and layouts: `{{> partials/header}}` loads `partials/header.hbs` from it.
   * Defaults to the views directory.
   */
  basedir?: string;
}

interface Compiled {
  render: Handlebars.TemplateDelegate;
  /** Names of the partials the template calls, such as `partials/header`. */
  partials: string[];
}

/** Collects the partials a template calls by name: `{{> name}}` and `{{#> name}}`. */
class PartialNames extends Handlebars.Visitor {
  names = new Set<string>();

  override PartialStatement(partial: hbs.AST.PartialStatement) {
    this.add(partial.name);
    super.PartialStatement(partial);
  }

  override PartialBlockStatement(partial: hbs.AST.PartialBlockStatement) {
    this.add(partial.name);
    super.PartialBlockStatement(partial);
  }

  // A name written as a path or a string has an `original`; a dynamic name,
  // such as `{{> (lookup . 'name')}}`, is only known at render time.
  private add(name: hbs.AST.PathExpression | hbs.AST.SubExpression) {
    if (name.type === 'SubExpression' || name.original === '@partial-block') return;
    this.names.add(name.original);
  }
}

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

function read(kind: string, name: string, filepath: string, usedIn?: string): string {
  try {
    return readFileSync(filepath, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    const where = usedIn ? `, used in ${usedIn}` : '';
    const hint = name.endsWith('.hbs') ? ': leave out the .hbs extension' : '';
    throw new Error(`${kind} "${name}" not found at ${filepath}${where}${hint}`, {
      cause: error,
    });
  }
}

/**
 * Middleware to render Handlebars templates with `c.render()`.
 *
 * @param viewPath - Directory where the Handlebars templates are located.
 * @param options - Renderer options.
 */
export function handlebarsRenderer(
    viewPath: string,
    options: HandlebarsRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const compiled = new Map<string, Compiled>();

  function load(filepath: string, source: () => string): Compiled {
    const cached = compiled.get(filepath);
    if (cached) return cached;

    const text = source();
    let ast: hbs.AST.Program;
    try {
      ast = Handlebars.parse(text);
    } catch (error) {
      // Parsing only fails on a syntax error, whose message has the line.
      if (!(error instanceof Error)) throw error;
      throw new Error(`${filepath}: ${error.message}`, {cause: error});
    }

    const names = new PartialNames();
    names.accept(ast);
    // The global Handlebars, so that helpers registered on it work.
    const template = {render: Handlebars.compile(ast), partials: [...names.names]};
    if (useCache) compiled.set(filepath, template);
    return template;
  }

  // Handlebars only finds partials given to it: load the ones the page calls,
  // then the ones they call, from basedir.
  function loadPartials(page: Compiled, pagePath: string) {
    const partials: Record<string, Handlebars.TemplateDelegate> = {};
    const queue = page.partials.map((name) => ({name, usedIn: pagePath}));

    for (const {name, usedIn} of queue) {
      if (Object.hasOwn(partials, name)) continue;
      const filepath = path.resolve(basedir, `${name}.hbs`);
      if (!inside(basedir, filepath)) {
        throw new Error(`Partial "${name}" is outside ${basedir}, used in ${usedIn}`);
      }
      const partial = load(filepath, () => read('Partial', name, filepath, usedIn));
      partials[name] = partial.render;
      queue.push(...partial.partials.map((child) => ({name: child, usedIn: filepath})));
    }
    return partials;
  }

  function render(template: string, locals: Record<string, unknown>): string {
    const filepath = path.resolve(root, `${template}.hbs`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }

    const page = load(filepath, () => read('Template', template, filepath));
    const partials = loadPartials(page, filepath);

    try {
      return page.render(locals, {partials});
    } catch (error) {
      // Handlebars names neither the file nor the line of a runtime error.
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
