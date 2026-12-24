import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import swc from '@rollup/plugin-swc';
import json from '@rollup/plugin-json';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Pass the configuration explicitly because the Rollup plugin defaults to ES2020.
const swcConfig = JSON.parse(readFileSync(new URL('./.swcrc', import.meta.url), 'utf8'));

const banner = `/*!
 * ${pkg.title} ${pkg.version} <${pkg.homepage}>
 * Copyright (c) 2012 Niklas von Hertzen <https://hertzen.com>
 * Copyright (c) ${(new Date()).getFullYear()} ${pkg.author.name} <${pkg.author.url}>
 * Released under ${pkg.license} License
 */`;

export default {
    input: 'src/index.ts',
    output: [
        {
            file: pkg.main,
            name: pkg.title,
            format: 'umd',
            banner,
            sourcemap: true,
            generatedCode: { preset: 'es5' }
        },
        {
            file: pkg.module,
            format: 'esm',
            banner,
            sourcemap: true,
            generatedCode: { preset: 'es5' }
        },
    ],
    external: [],
    watch: {
        include: 'src/**',
    },
    plugins: [
        // Allow node_modules resolution, so you can use 'external' to control
        // which external modules to include in the bundle
        // https://github.com/rollup/rollup-plugin-node-resolve#usage
        resolve({ extensions: ['.mjs', '.js', '.json', '.node', '.ts'] }),
        // Allow json resolution
        json(),
        // Strip TypeScript and lower the source to ES5. Type checking and declarations
        // are handled by the TypeScript CLI separately.
        swc({
            include: 'src/**/*.ts',
            swc: { ...swcConfig, swcrc: false, configFile: false }
        }),
        // Allow bundling cjs modules (unlike webpack, rollup doesn't understand cjs)
        commonjs({
            include: 'node_modules/**'
        }),

    ],
};
