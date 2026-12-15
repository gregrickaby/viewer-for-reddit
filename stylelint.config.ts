import type { Config } from 'stylelint'

const config: Config = {
  extends: ['stylelint-config-standard'],
  plugins: ['./stylelint/require-components-layer.ts'],
  ignoreFiles: ['.next/**', 'coverage/**', 'node_modules/**'],
  rules: {
    'viewer-for-reddit/require-components-layer': true,
    // CSS Modules are consumed from TS as `styles.fooBar`.
    'selector-class-pattern': [
      '^[a-z][a-zA-Z0-9]*$',
      { message: 'Use camelCase class names in CSS Modules.' },
    ],
    // Colors come from tokens (app/styles/tokens.css) only.
    'color-no-hex': true,
    'color-named': 'never',
    'declaration-no-important': true,
  },
  overrides: [
    {
      files: ['app/styles/tokens.css'],
      rules: { 'color-no-hex': null },
    },
    {
      // Global styles may target Reddit's own markup classes and state attributes.
      files: ['app/styles/*.css'],
      rules: { 'selector-class-pattern': null },
    },
    {
      // CSS Carousel is newer than Stylelint's selector lists:
      // `::scroll-button(left|right)` arguments and `:target-current` are spec syntax.
      files: ['components/media/gallery.module.css'],
      rules: {
        'selector-type-no-unknown': [true, { ignoreTypes: ['left', 'right'] }],
        'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['target-current'] }],
      },
    },
    {
      // `:global` keeps Reddit's own markup classes unhashed inside a CSS Module,
      // and lets a module key structural rules on the layout (`:root[data-layout]`).
      files: [
        'components/reddit-html.module.css',
        'app/(app)/layout.module.css',
        'components/feed/feed.module.css',
        'components/thread/thread.module.css',
      ],
      rules: { 'selector-pseudo-class-no-unknown': [true, { ignorePseudoClasses: ['global'] }] },
    },
    {
      // Reduced-motion overrides must beat component animations.
      files: ['app/styles/base.css'],
      rules: { 'declaration-no-important': null },
    },
  ],
}

export default config
