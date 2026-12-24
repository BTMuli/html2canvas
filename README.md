@btmuli/html2canvas
===========

[Repository](https://github.com/BTMuli/html2canvas) | [Upstream](https://github.com/niklasvh/html2canvas) | [Configuration](docs/configuration.md) | [CSS features](docs/features.md) | [Upstream documentation](https://html2canvas.hertzen.com)

[![Gitter](https://badges.gitter.im/Join%20Chat.svg)](https://gitter.im/niklasvh/html2canvas?utm_source=badge&utm_medium=badge&utm_campaign=pr-badge)
![CI](https://github.com/BTMuli/html2canvas/actions/workflows/ci.yml/badge.svg?branch=dev)
[![NPM Downloads](https://img.shields.io/npm/dm/@btmuli/html2canvas.svg)](https://www.npmjs.org/package/@btmuli/html2canvas)
[![NPM Version](https://img.shields.io/npm/v/@btmuli/html2canvas.svg)](https://www.npmjs.org/package/@btmuli/html2canvas)

This fork is published as `@btmuli/html2canvas`. The `upstream` branch preserves upstream history; development happens on `dev`.
The original project and copyright belong to Niklas von Hertzen and the html2canvas contributors.

#### JavaScript HTML renderer

The script allows you to take "screenshots" of webpages or parts of it, directly on the users browser. The screenshot is based on the DOM and as such may not be 100% accurate to the real representation as it does not make an actual screenshot, but builds the screenshot based on the information available on the page.

### How does it work?

The script renders the current page as a canvas image, by reading the DOM and the different styles applied to the elements.

It does **not require any rendering from the server**, as the whole image is created on the **client's browser**. However, as it is heavily dependent on the browser, this library is _not suitable_ to be used in nodejs.
It doesn't magically circumvent any browser content policy restrictions either, so rendering cross-origin content will require a [proxy](https://github.com/niklasvh/html2canvas/wiki/Proxies) to get the content to the [same origin](http://en.wikipedia.org/wiki/Same_origin_policy).

The script is still in a **very experimental state**, so I don't recommend using it in a production environment nor start building applications with it yet, as there will be still major changes made.

### Browser compatibility

The library should work fine on the following browsers (with `Promise` polyfill):

- Firefox 3.5+
- Google Chrome
- Opera 12+
- IE9+
- Safari 6+

As each CSS property needs to be manually built to be supported, there are a number of properties that are not yet supported.

### Usage

    $ pnpm add @btmuli/html2canvas

```javascript
import html2canvas from "@btmuli/html2canvas";
```

The browser bundle continues to expose `window.html2canvas`.

The html2canvas library utilizes `Promise`s and expects them to be available in the global context. If you wish to
support [older browsers](http://caniuse.com/#search=promise) that do not natively support `Promise`s, please include a polyfill such as
[es6-promise](https://github.com/jakearchibald/es6-promise) before including `html2canvas`.

To render an `element` with html2canvas, simply call:
` html2canvas(element[, options]);`

The function returns a [Promise](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise) containing the `<canvas>` element. Simply add a promise fulfillment handler to the promise using `then`:

    html2canvas(document.body).then(function(canvas) {
        document.body.appendChild(canvas);
    });

### Troubleshooting

- Missing cross-origin images: enable `useCORS` when the image server permits CORS, or configure a proxy. Allowing a tainted canvas does not make its pixels exportable.
- Truncated or empty canvas: browser canvas size limits vary. For scrollable content, try setting `windowWidth: element.scrollWidth` and `windowHeight: element.scrollHeight`; reduce the output `scale` if the resulting canvas is too large.
- CSS effects that look different: consult the [supported features](docs/features.md); unsupported or partially supported CSS may not match the browser's native rendering.

### Building

Builds are generated in `dist/` and included in the npm package.

Clone git repository:

    $ git clone https://github.com/BTMuli/html2canvas.git

Use Node.js 24.8 or newer and pnpm 12.30.1 for development. The package manager version is pinned in `package.json`.

Install dependencies:

    $ pnpm install --frozen-lockfile

Build browser bundle

    $ pnpm run build

### Formatting

- `pnpm prettier` formats source, configuration, and documentation.
- `pnpm format:check` checks formatting without writing files.
- `pnpm lint:check` checks code and JSON/YAML rules; `pnpm lint:fix` applies fixes.
- The Husky pre-commit hook runs lint-staged on staged files.

Generated output, the lockfile, and rendering fixtures are excluded from formatting to preserve test inputs.

### Examples

For more information and examples, please visit the [homepage](https://html2canvas.hertzen.com) or try the [test console](https://html2canvas.hertzen.com/tests/).

### Publishing

The `publish.yml` workflow follows MuCli's version-tag publishing flow: pushing a stable `vMAJOR.MINOR.PATCH` tag installs dependencies with pnpm, checks the code, builds the package, and publishes it to npm.
The tag must match `package.json.version`. The workflow uses Node.js 24.8.0 and npm's OIDC trusted publishing; `npm publish` is used only for the registry publishing step.

Before the first CI publication, configure the npm trusted publisher for `@btmuli/html2canvas` with GitHub owner `BTMuli`, repository `html2canvas`, and workflow `publish.yml`, allowing direct publishing.
If npm requires the package to exist before configuring its publisher, create the initial publication with maintainer credentials first. See [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/).

### Contributing

If you wish to contribute to this fork, please send pull requests to the `dev` branch. Before submitting any changes, try and test that the changes work with all the supported browsers. If some CSS property isn't supported or is incomplete, please create appropriate tests for it as well before submitting any code changes.
