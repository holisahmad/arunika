import test from "node:test";
import assert from "node:assert/strict";
import { computeReaderPageBox } from "../src/lib/ebook-reader-fit.ts";

test("Pas Halaman fits portrait 1200x1703 inside 414px mobile & 1440px desktop without clipping", () => {
  const mobile = computeReaderPageBox({
    viewportW: 414,
    viewportH: 660,
    naturalW: 1200,
    naturalH: 1703,
    fitMode: "page",
    zoomScale: 1,
  });
  assert.ok(mobile.width <= 414 && mobile.height <= 660);

  const desktop = computeReaderPageBox({
    viewportW: 1392,
    viewportH: 740,
    naturalW: 1200,
    naturalH: 1703,
    fitMode: "page",
    zoomScale: 1,
  });
  assert.ok(desktop.width <= 1392 && desktop.height <= 740);
  assert.equal(desktop.height, 740);
});

test("Pas Halaman fits landscape 1703x1200 inside 414px mobile & 1440px desktop", () => {
  const mobile = computeReaderPageBox({
    viewportW: 414,
    viewportH: 660,
    naturalW: 1703,
    naturalH: 1200,
    fitMode: "page",
    zoomScale: 1,
  });
  assert.equal(mobile.width, 414);
  assert.ok(mobile.height <= 660);

  const desktop = computeReaderPageBox({
    viewportW: 1392,
    viewportH: 740,
    naturalW: 1703,
    naturalH: 1200,
    fitMode: "page",
    zoomScale: 1,
  });
  assert.ok(desktop.width <= 1392 && desktop.height <= 740);
});

test("Lebar Penuh & Zoom 125%/150% expand dimensions for full vertical & horizontal scroll", () => {
  const desktopWidth = computeReaderPageBox({
    viewportW: 1392,
    viewportH: 740,
    naturalW: 1200,
    naturalH: 1703,
    fitMode: "width",
    zoomScale: 1,
  });
  assert.equal(desktopWidth.width, 1392);
  assert.ok(desktopWidth.height > 740);

  const zoomed = computeReaderPageBox({
    viewportW: 414,
    viewportH: 660,
    naturalW: 1200,
    naturalH: 1703,
    fitMode: "width",
    zoomScale: 1.5,
  });
  assert.equal(zoomed.width, 621);
  assert.ok(zoomed.height > 660);
});
