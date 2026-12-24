import { Bounds } from "../css/layout/bounds";
import { OBJECT_FIT } from "../css/property-descriptors/object-fit";

const component = (value: string, free: number): number => {
  if (value === "center") return free / 2;
  if (value === "left" || value === "top") return 0;
  if (value === "right" || value === "bottom") return free;
  const length = /^([+-]?(?:\d*\.\d+|\d+\.?\d*))(px|%)?$/.exec(value);
  if (length) return length[2] === "%" ? (Number(length[1]) / 100) * free : Number(length[1]);
  const calc = /^calc\(\s*([+-]?(?:\d*\.\d+|\d+))%\s*([+-])\s*(\d*\.?\d+)px\s*\)$/.exec(value);
  if (calc) return (Number(calc[1]) / 100) * free + (calc[2] === "+" ? 1 : -1) * Number(calc[3]);
  return free / 2;
};

const horizontal = (value: string) => value === "left" || value === "right";
const vertical = (value: string) => value === "top" || value === "bottom";
const isKeyword = (value: string) => horizontal(value) || vertical(value) || value === "center";

export const resolveObjectPosition = (
  value: string,
  freeX: number,
  freeY: number,
): [number, number] => {
  const tokens = value.toLowerCase().match(/calc\([^)]*\)|[^\s]+/g) || [];
  if (!tokens.length) return [freeX / 2, freeY / 2];
  if (tokens.length === 1) {
    return vertical(tokens[0])
      ? [freeX / 2, component(tokens[0], freeY)]
      : [component(tokens[0], freeX), freeY / 2];
  }
  if (tokens.length === 2) {
    const [a, b] = tokens;
    return vertical(a) || horizontal(b)
      ? [component(b, freeX), component(a, freeY)]
      : [component(a, freeX), component(b, freeY)];
  }
  let x: number | undefined;
  let y: number | undefined;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (horizontal(token) || vertical(token)) {
      const free = horizontal(token) ? freeX : freeY;
      const offset =
        i + 1 < tokens.length && !isKeyword(tokens[i + 1]) ? component(tokens[++i], free) : 0;
      const position = token === "right" || token === "bottom" ? free - offset : offset;
      if (horizontal(token)) x = position;
      else y = position;
    }
  }
  return [x ?? freeX / 2, y ?? freeY / 2];
};

export const calculateObjectFitBounds = (
  fit: OBJECT_FIT,
  position: string,
  naturalWidth: number,
  naturalHeight: number,
  clientWidth: number,
  clientHeight: number,
): Bounds | null => {
  if (
    ![naturalWidth, naturalHeight, clientWidth, clientHeight].every(
      (size) => isFinite(size) && size > 0,
    )
  ) {
    return null;
  }
  if (fit === OBJECT_FIT.FILL) return new Bounds(0, 0, clientWidth, clientHeight);
  const contain = Math.min(clientWidth / naturalWidth, clientHeight / naturalHeight);
  const ratio =
    fit === OBJECT_FIT.CONTAIN
      ? contain
      : fit === OBJECT_FIT.COVER
        ? Math.max(clientWidth / naturalWidth, clientHeight / naturalHeight)
        : fit === OBJECT_FIT.SCALE_DOWN
          ? Math.min(1, contain)
          : 1;
  const width = naturalWidth * ratio;
  const height = naturalHeight * ratio;
  const [left, top] = resolveObjectPosition(position, clientWidth - width, clientHeight - height);
  return new Bounds(left, top, width, height);
};
