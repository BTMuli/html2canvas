// Only CSS blend modes with equivalent Canvas operations. Never pass arbitrary
// strings such as "copy" to the compositor.
const modes: GlobalCompositeOperation[] = [
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
  "exclusion",
  "hue",
  "saturation",
  "color",
  "luminosity",
];

export const blendOperation = (value: string): GlobalCompositeOperation =>
  modes.indexOf(value as GlobalCompositeOperation) !== -1
    ? (value as GlobalCompositeOperation)
    : "source-over";
