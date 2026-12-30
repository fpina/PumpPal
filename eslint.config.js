import prettier from 'eslint-config-prettier';
import js from '@eslint/js';
import { includeIgnoreFile } from '@eslint/compat';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import { fileURLToPath } from 'node:url';
import ts from 'typescript-eslint';
import svelteConfig from './svelte.config.js';

const gitignorePath = fileURLToPath(new URL('./.gitignore', import.meta.url));

const outsideTraining = [
	'$lib/**',
	'$app/**',
	'$env/**',
	'@sveltejs/**',
	'svelte',
	'svelte/**',
	'drizzle-orm',
	'drizzle-orm/**',
	'postgres',
	'better-auth',
	'better-auth/**',
	'node:*'
];

/** @param {string} layer @param {string[]} outerLayers */
function trainingBoundary(layer, outerLayers) {
	return {
		files: [`src/lib/training/${layer}/**/*.ts`],
		ignores: ['**/*.test.ts'],
		rules: {
			'@typescript-eslint/no-restricted-imports': [
				'error',
				{
					patterns: [
						{
							group: [...outsideTraining, ...outerLayers],
							message: `The training ${layer} layer may only depend on inner training layers.`
						}
					]
				}
			]
		}
	};
}

export default ts.config(
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs.recommended,
	prettier,
	...svelte.configs.prettier,
	{
		languageOptions: {
			globals: { ...globals.browser, ...globals.node }
		},
		rules: { 'no-undef': 'off' }
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser,
				svelteConfig
			}
		}
	},
	// The training rules stay testable without a database, a framework, or a browser.
	trainingBoundary('domain', ['../application/**', '../infrastructure/**']),
	trainingBoundary('application', ['../infrastructure/**'])
);
