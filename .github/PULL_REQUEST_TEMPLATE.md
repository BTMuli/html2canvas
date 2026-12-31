## Summary

<!-- Explain the problem, the change and why it is needed. Link an upstream PR or issue if relevant. -->

## Validation

<!-- State the exact commands and results. For rendering changes, include a focused reproduction or regression fixture and the browser(s) used. -->

- [ ] `pnpm run lint`
- [ ] `pnpm run format:check`
- [ ] `pnpm run unittest --runInBand`
- [ ] `pnpm run build`
- [ ] `pnpm run test:browser` after the build for rendering or capture changes (list the engines tested)
- [ ] `pnpm run karma` after the build when the full reftest suite is relevant

## Compatibility

<!-- Note API or rendering limitations, and any browser compatibility changes. -->

Target the `dev` branch. Keep changes focused and update the relevant documentation when behavior changes.
