import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const packages = ['svg-icon', 'md-input', 'input', 'bg-svg', 'popover', 'dropdown', 'select', 'toggle', 'directives'];

export default defineConfig({
  resolve: {
    // Match the demo's TypeScript aliases when Vite loads an external library peer.
    alias: Object.fromEntries(packages.map(name => [
      `@ng-ar/${name}`,
      fileURLToPath(new URL(`../../dist/${name}/fesm2022/ng-ar-${name}.mjs`, import.meta.url)),
    ])),
  },
});
