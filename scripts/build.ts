// Builds the package of the current directory: `bun run build` in packages/<engine>.
import {copyFile, rm} from 'node:fs/promises';
import path from 'node:path';
import type {BuildConfig} from 'bun';
import ts from 'typescript';

const repository = path.resolve(import.meta.dir, '..');
const pkg = await Bun.file('package.json').json();

await rm('dist', {recursive: true, force: true});

// The engine and Hono stay imports: the user's install provides them.
const config: BuildConfig = {
  entrypoints: ['src/index.ts'],
  outdir: 'dist',
  target: 'node',
  external: [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.peerDependencies ?? {}),
  ],
};

const results = await Promise.all([
  Bun.build({...config, format: 'esm', naming: '[name].js'}),
  Bun.build({...config, format: 'cjs', naming: '[name].cjs'}),
]);
for (const result of results) {
  if (!result.success) {
    console.error(...result.logs);
    process.exit(1);
  }
}

// Type declarations, with the compiler options every package shares.
const base = ts.readConfigFile(path.join(repository, 'tsconfig.base.json'), ts.sys.readFile);
const {options} = ts.convertCompilerOptionsFromJson(base.config.compilerOptions, repository);
const program = ts.createProgram(['src/index.ts'], {
  ...options,
  noEmit: false,
  declaration: true,
  emitDeclarationOnly: true,
  rootDir: 'src',
  outDir: 'dist',
});
const diagnostics = [...ts.getPreEmitDiagnostics(program), ...program.emit().diagnostics];
if (diagnostics.length > 0) {
  console.error(
      ts.formatDiagnosticsWithColorAndContext(diagnostics, {
        getCanonicalFileName: (name) => name,
        getCurrentDirectory: () => process.cwd(),
        getNewLine: () => '\n',
      }),
  );
  process.exit(1);
}

// npm only ships a license found in the package folder: copy the one of the
// repository, which git ignores there.
await copyFile(path.join(repository, 'LICENSE'), 'LICENSE');
