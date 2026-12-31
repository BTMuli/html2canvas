import { SMALL_IMAGE } from "../core/util";
export interface FontMetric {
  baseline: number;
  middle: number;
}

const SAMPLE_TEXT = "Hidden Text";

export class FontMetrics {
  private readonly _data: { [key: string]: FontMetric };
  private readonly _document: Document;

  constructor(document: Document) {
    this._data = {};
    this._document = document;
  }

  private parseMetrics(font: string, sample: string, height?: number): FontMetric {
    const container = this._document.createElement("div");
    const img = this._document.createElement("img");
    const span = this._document.createElement("span");

    const body = this._document.body as HTMLBodyElement;

    container.style.visibility = "hidden";
    container.style.font = font;
    container.style.margin = "0";
    container.style.padding = "0";
    container.style.whiteSpace = "nowrap";

    body.appendChild(container);

    img.src = SMALL_IMAGE;
    img.width = 1;
    img.height = 1;

    img.style.margin = "0";
    img.style.padding = "0";
    img.style.verticalAlign = "baseline";
    img.style.display = "inline";

    span.style.display = "inline";
    span.style.font = font;
    span.style.margin = "0";
    span.style.padding = "0";

    span.appendChild(this._document.createTextNode(SAMPLE_TEXT));
    container.appendChild(span);
    container.appendChild(img);
    // The bottom edge of an inline image with no margin sits on the alphabetic baseline.
    let baseline = img.offsetTop + img.offsetHeight - span.offsetTop;
    // A fallback font can expand the text Range without expanding its inline span.
    // Measure the same text as parseTextBounds only when its height differs.
    if (height && height !== span.offsetHeight && this._document.createRange) {
      span.textContent = sample;
      const range = this._document.createRange();
      range.selectNodeContents(span);
      if (range.getBoundingClientRect) {
        const bounds = range.getBoundingClientRect();
        if (bounds.height === height) baseline = img.getBoundingClientRect().bottom - bounds.top;
      }
    }

    container.removeChild(span);
    container.appendChild(this._document.createTextNode(SAMPLE_TEXT));

    container.style.lineHeight = "normal";
    img.style.verticalAlign = "super";

    const middle = img.offsetTop - container.offsetTop + 2;

    body.removeChild(container);

    return { baseline, middle };
  }

  getMetrics(font: string, sample = SAMPLE_TEXT, height?: number): FontMetric {
    const key = height ? `${height}:${font}` : font;
    if (typeof this._data[key] === "undefined") {
      this._data[key] = this.parseMetrics(font, sample, height);
    }

    return this._data[key];
  }
}
