# Pug Renderer Middleware for Hono

# Description

This is a middleware for the Hono framework that allows you to render Pug
templates. It provides a simple way to integrate Pug rendering into your Hono
applications.

# Installation

To install the middleware, you can use npm or yarn:

```bash
npm install @lucasvbr/hono-pug
```

or

```bash
yarn add @lucasvbr/hono-pug
```

or

```bash
pnpm add @lucasvbr/hono-pug
```

or

```bash
bun add @lucasvbr/hono-pug
```

# Usage

## Basic Example

```javascript
import {Hono} from 'hono';
import {pugRenderer} from '@lucasvbr/hono-pug';
import path from 'node:path';

const app = new Hono();

app.use('*', pugRenderer(path.join(import.meta.dirname, 'views')));

app.get('/', (c) => {
  return c.render('index');
});

export default app;
```

## Variables

Pass variables to the template with the second argument of `c.render()`:

```javascript
app.get('/', (c) => {
  return c.render('index', {
    title: 'My Page',
    message: 'Hello, world!'
  });
});
```

## Options

```javascript
app.use('*', pugRenderer('./views', {cache: true}));
```

| Option    | Default                                      | Description                                                       |
|-----------|----------------------------------------------|-------------------------------------------------------------------|
| `cache`   | `true` when `NODE_ENV` is `production`       | Keep compiled templates in memory                                 |
| `basedir` | the views directory                          | Root of absolute includes, such as `include /partials/header`     |

# Author

[@LucasVbr](https://github.com/LucasVbr)

# License

MIT

