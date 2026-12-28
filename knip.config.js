import browserSources from './tools/browser-sources.cjs';

export default {
  entry: [
    ...browserSources.entries.map((entry) => 'src/infrastructure/' + entry + '.js'),
    'tests/**/*.cjs',
    'tests/types/**/*.ts',
    'tools/preview-*.cjs',
    'tools/bake-*.cjs',
    'tools/build-pages.cjs',
    'tools/browser-sources.cjs',
  ],
  project: ['src/**/*.{js,ts}', 'tests/**/*.{cjs,ts}', 'tools/**/*.cjs', '*.{js,cjs}'],
};
