# @lucasvbr/hono-pug

## 0.2.1

### Patch Changes

- 59c6a9c: A missing template now throws `Template "x" not found at <path>`, with a hint when the name ends with `.pug`, instead of the raw `ENOENT` error.

  The package now lives in [hono-renderers](https://github.com/LucasVbr/hono-renderers), with the other renderers: `repository`, `homepage` and `bugs` point there. Nothing else changes.
