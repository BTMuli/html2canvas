---
title: "Getting Started"
description: "Learn how to start using html2canvas"
previousUrl: "/documentation"
previousTitle: "About"
nextUrl: "/configuration"
nextTitle: "Configuration"
---

## Installing

Install this fork as `@btmuli/html2canvas`. The original project is [html2canvas](https://github.com/niklasvh/html2canvas).

### pnpm

    pnpm add @btmuli/html2canvas

```javascript
import html2canvas from '@btmuli/html2canvas';
```
    
## Usage

To render an `element` with html2canvas with some (optional) [options](/configuration/), simply call `html2canvas(element, options);`

```javascript
html2canvas(document.body).then(function(canvas) {
    document.body.appendChild(canvas);
});
```
