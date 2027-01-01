import type {MiddlewareHandler} from 'hono';
import mjml from 'mjml';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';

declare module 'hono' {
  interface ContextRenderer {
    /**
     * Renders an MJML template.
     *
     * @param template - Template name, relative to the views directory, without the `.mjml` extension.
     * @param locals - Variables given to the `template` option.
     */
    (
        template: string,
        locals?: Record<string, unknown>,
    ): Response | Promise<Response>;
  }
}

/**
 * Fills in the variables of the HTML that MJML made, with a template engine.
 *
 * @param html - HTML of the MJML template, where `{{ name }}` is still as written.
 * @param locals - Variables given to `c.render()`.
 */
export type MjmlTemplate = (
  html: string,
  locals: Record<string, unknown>,
) => string | Promise<string>;

export interface MjmlRendererOptions {
  /**
   * Keep the HTML of MJML templates in memory.
   * Defaults to `true` when `NODE_ENV` is `production`.
   */
  cache?: boolean;
  /**
   * Directory that `mj-include` can read from, as well as the views directory.
   * Defaults to the views directory.
   */
  basedir?: string;
  /**
   * The template engine that fills in the variables. MJML has none: without
   * this option, `c.render()` takes no variables.
   */
  template?: MjmlTemplate;
}

interface MjmlNode {
  tagName?: string;
  file?: string;
  line?: number;
  errors?: {type: string}[];
  children?: MjmlNode[];
}

/** The `mj-include` that MJML refused, which it only marks in its tree. */
function refusedIncludes(node: MjmlNode, found: MjmlNode[] = []): MjmlNode[] {
  if (node.errors?.some((error) => error.type === 'include-denied')) found.push(node);
  for (const child of node.children ?? []) refusedIncludes(child, found);
  return found;
}

function inside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
}

/**
 * Middleware to render MJML templates with `c.render()`.
 *
 * @param viewPath - Directory where the MJML templates are located.
 * @param options - Renderer options.
 */
export function mjmlRenderer(
    viewPath: string,
    options: MjmlRendererOptions = {},
): MiddlewareHandler {
  const root = path.resolve(viewPath);
  const basedir = path.resolve(options.basedir ?? root);
  const useCache = options.cache ?? process.env.NODE_ENV === 'production';
  const allowed = basedir === root ? root : `${root} and ${basedir}`;
  const {template: fill} = options;
  const pages = new Map<string, string>();

  async function toHtml(filepath: string): Promise<string> {
    const cached = useCache ? pages.get(filepath) : undefined;
    if (cached !== undefined) return cached;

    let result: Awaited<ReturnType<typeof mjml>>;
    try {
      // MJML reads includes only when asked to, and only inside the folder of
      // the template and `includePath`.
      result = await mjml(await readFile(filepath, 'utf8'), {
        filePath: filepath,
        actualPath: filepath,
        ignoreIncludes: false,
        includePath: [root, basedir],
        validationLevel: 'strict',
      });
    } catch (error) {
      // Its validation errors are in a list, with their file and line.
      const errors = (error as {errors?: {formattedMessage: string}[]}).errors;
      if (!errors?.length) throw error;
      throw new Error(errors.map((e) => e.formattedMessage).join('\n'), {cause: error});
    }

    // MJML puts a comment in place of an include it refuses, even when strict.
    const refused = refusedIncludes(result.json as MjmlNode);
    if (refused.length) {
      throw new Error(refused.map((node) =>
        `Line ${node.line} of ${node.file} (mj-include) — ` +
        `the file does not exist or is outside ${allowed}`,
      ).join('\n'));
    }

    if (useCache) pages.set(filepath, result.html);
    return result.html;
  }

  async function render(template: string, locals: Record<string, unknown>): Promise<string> {
    const filepath = path.resolve(root, `${template}.mjml`);
    if (!inside(root, filepath)) {
      throw new Error(`Template "${template}" is outside the views directory`);
    }
    if (!existsSync(filepath)) {
      const hint = template.endsWith('.mjml') ? ': leave out the .mjml extension' : '';
      throw new Error(`Template "${template}" not found at ${filepath}${hint}`);
    }
    if (!fill && Object.keys(locals).length) {
      throw new Error(
          `MJML has no variables: give mjmlRenderer a \`template\` option to fill them in "${template}"`,
      );
    }

    const html = await toHtml(filepath);
    return fill ? fill(html, locals) : html;
  }

  return async (c, next) => {
    c.setRenderer(async (template: string, locals: Record<string, unknown> = {}) =>
      c.html(await render(template, locals)),
    );
    await next();
  };
}
