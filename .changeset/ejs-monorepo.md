---
"@lucasvbr/hono-ejs": patch
---

Includes must now stay in the views folder or in `basedir`: an include that leaves them, such as `include('../secret')` or an include built from a request value, throws an error instead of reading and running the file.

The package now lives in [hono-renderers](https://github.com/LucasVbr/hono-renderers), with the other renderers: `repository`, `homepage` and `bugs` point there. Nothing else changes.
