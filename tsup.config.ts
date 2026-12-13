import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: {
      core: "src/core.ts",
    },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    clean: false,
    splitting: false,
    treeshake: false,
    target: "es2022",
  },
  {
    entry: {
      react: "src/react.ts",
    },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    clean: false,
    splitting: false,
    treeshake: false,
    target: "es2022",
    external: ["react", "react-dom"],
    banner: {
      js: '"use client";',
    },
  },
  {
    entry: {
      index: "src/index.ts",
    },
    format: ["esm"],
    dts: true,
    sourcemap: true,
    clean: false,
    splitting: false,
    treeshake: false,
    target: "es2022",
    external: ["react", "react-dom"],
    esbuildPlugins: [
      {
        name: "preserve-subpath-boundaries",
        setup(build) {
          build.onResolve({ filter: /^\.\/(core|react)$/ }, (args) => ({
            path: `${args.path}.js`,
            external: true,
          }));
        },
      },
    ],
  },
]);
