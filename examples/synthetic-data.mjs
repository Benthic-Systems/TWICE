/**
 * Original synthetic Spine 3.8.99 data for the TWICE examples.
 * Generated procedurally - no game assets and no external images are used.
 */

export const VIEW_WIDTH = 256;
export const VIEW_HEIGHT = 256;

export const skeletonJson = {
  skeleton: { spine: "3.8.99", name: "twice-synthetic", width: 200, height: 200 },
  bones: [
    { name: "root" },
    { name: "arm", parent: "root", x: 40, y: 60, length: 70 },
    { name: "hand", parent: "arm", x: 70, length: 24 },
    { name: "target", parent: "root", x: 150, y: 110 },
  ],
  slots: [
    { name: "backdrop", bone: "root", attachment: "panel" },
    { name: "limb", bone: "arm", attachment: "bar" },
    { name: "handSlot", bone: "hand", attachment: "hand" },
    { name: "targetSlot", bone: "target", attachment: "marker" },
  ],
  skins: [{
    name: "default",
    attachments: {
      backdrop: { panel: { type: "region", width: 180, height: 140, x: 100, y: 100 } },
      limb: { bar: { type: "region", width: 70, height: 12, x: 35 } },
      handSlot: { hand: { type: "region", width: 24, height: 24, x: 10 } },
      targetSlot: { marker: { type: "region", width: 16, height: 16 } },
    },
  }],
  transform: [{ name: "aim", bones: ["hand"], target: "target", rotateMix: 0.5, translateMix: 0, scaleMix: 0, shearMix: 0 }],
  animations: {
    wave: {
      bones: {
        arm: { rotate: [{ time: 0, angle: 0 }, { time: 0.5, angle: -18 }, { time: 1, angle: 0 }] },
        hand: { rotate: [{ time: 0, angle: 0 }, { time: 0.5, angle: 25 }, { time: 1, angle: 0 }] },
      },
      transform: {
        aim: [{ time: 0, rotateMix: 0 }, { time: 0.5, rotateMix: 0.8 }, { time: 1, rotateMix: 0 }],
      },
    },
  },
};

export const PAGE_NAME = "page.png";

export const atlasText = `${PAGE_NAME}
size: 64,64
format: RGBA8888
filter: Nearest, Nearest
repeat: none
panel
  xy: 0, 0
  size: 32, 32
  orig: 32, 32
  offset: 0, 0
bar
  xy: 32, 0
  size: 32, 8
  orig: 32, 8
  offset: 0, 0
hand
  xy: 32, 8
  size: 16, 16
  orig: 16, 16
  offset: 0, 0
marker
  xy: 48, 8
  size: 16, 16
  orig: 16, 16
  offset: 0, 0
`;

/** Original procedural texture page: four painted regions, straight alpha. */
export function buildPage() {
  const size = 64;
  const data = new Uint8ClampedArray(size * size * 4);
  const paint = (x0, y0, w, h, colorAt) => {
    for (let y = y0; y < y0 + h; y += 1) {
      for (let x = x0; x < x0 + w; x += 1) {
        const [r, g, b, a] = colorAt(x - x0, y - y0);
        const index = (y * size + x) * 4;
        data[index] = r;
        data[index + 1] = g;
        data[index + 2] = b;
        data[index + 3] = a;
      }
    }
  };
  paint(0, 0, 32, 32, (x, y) => ((x + y) % 8 < 2 ? [30, 60, 90, 255] : [20, 40, 60, 255]));
  paint(32, 0, 32, 8, (x) => (x % 8 < 4 ? [255, 180, 60, 255] : [220, 120, 30, 255]));
  paint(32, 8, 16, 16, (x, y) => ((x - 8) ** 2 + (y - 8) ** 2 < 48 ? [230, 80, 180, 255] : [120, 30, 90, 255]));
  paint(48, 8, 16, 16, (x, y) => (Math.abs(x - 8) < 3 || Math.abs(y - 8) < 3 ? [120, 240, 160, 255] : [20, 90, 50, 255]));
  return { width: size, height: size, data, pma: false };
}