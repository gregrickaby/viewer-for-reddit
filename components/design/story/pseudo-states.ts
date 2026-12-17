/**
 * Story parameters that force the pressed and focused look inside a `StateTable`, through the
 * pseudo states addon. The components get no props for this.
 */
export const FORCED_STATES = {
  pseudo: {
    // Under Vitest the story is not inside `#storybook-root`, which is where the addon looks.
    rootSelector: 'body',
    active: '[data-state="pressed"] :is(button, a)',
    focusVisible: '[data-state="focused"] :is(button, a):first-of-type',
  },
} as const
