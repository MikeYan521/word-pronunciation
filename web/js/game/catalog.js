export const ROOM = Object.freeze({
  id: "bedroom",
  cols: 12,
  rows: 8,
  petSize: 2.45,
});

export const FURNITURE_CATALOG = Object.freeze({
  rug: {
    name: "奶油圆地毯",
    asset: "furniture-rug.svg",
    widthUnits: 6.5,
    footprint: { w: 5.8, h: 2.45 },
    solid: false,
    layerOffset: -700,
    default: { x: 6.0, y: 5.95 },
  },
  desk: {
    name: "窗边书桌",
    asset: "furniture-desk.svg",
    widthUnits: 3.55,
    footprint: { w: 3.25, h: 1.2 },
    solid: true,
    layerOffset: 0,
    default: { x: 3.0, y: 2.72 },
  },
  chair: {
    name: "软垫学习椅",
    asset: "furniture-chair.svg",
    widthUnits: 1.45,
    footprint: { w: 1.15, h: 0.95 },
    solid: true,
    layerOffset: 10,
    default: { x: 3.18, y: 4.16 },
  },
  bookshelf: {
    name: "原木书架",
    asset: "furniture-bookshelf.svg",
    widthUnits: 2.55,
    footprint: { w: 2.25, h: 0.66 },
    solid: false,
    layerOffset: -20,
    default: { x: 6.05, y: 4.15 },
  },
  bed: {
    name: "蓝格软床",
    asset: "furniture-bed.svg",
    widthUnits: 3.35,
    footprint: { w: 3.1, h: 2.2 },
    solid: true,
    layerOffset: -10,
    default: { x: 8.62, y: 4.32 },
  },
  nightstand: {
    name: "星星床头柜",
    asset: "furniture-nightstand.svg",
    widthUnits: 1.22,
    footprint: { w: 1.05, h: 0.74 },
    solid: true,
    layerOffset: 20,
    default: { x: 10.55, y: 2.28 },
  },
  beanbag: {
    name: "猫咪豆袋",
    asset: "furniture-beanbag.svg",
    widthUnits: 2.2,
    footprint: { w: 1.95, h: 1.35 },
    solid: true,
    layerOffset: 5,
    default: { x: 2.05, y: 6.55 },
  },
  plant: {
    name: "落地绿植",
    asset: "furniture-plant.svg",
    widthUnits: 1.75,
    footprint: { w: 1.45, h: 1.0 },
    solid: true,
    layerOffset: 15,
    default: { x: 8.82, y: 6.95 },
  },
});

export const DEFAULT_OBJECT_IDS = Object.freeze([
  "rug",
  "desk",
  "chair",
  "bookshelf",
  "bed",
  "nightstand",
  "beanbag",
  "plant",
]);

export const PET_ANCHORS = Object.freeze({
  study: { objectId: "desk", offsetX: 0.35, offsetY: 1.45 },
  read: { objectId: "desk", offsetX: 0.35, offsetY: 1.45 },
  sleep: { objectId: "bed", offsetX: -0.65, offsetY: 1.75 },
  eat: { objectId: "beanbag", offsetX: 1.25, offsetY: 0.45 },
  play: { objectId: "rug", offsetX: 1.3, offsetY: 0.25 },
});

export function furnitureMeta(catalogId) {
  return FURNITURE_CATALOG[catalogId] || null;
}

export function makeDefaultObject(catalogId) {
  const meta = furnitureMeta(catalogId);
  if (!meta) return null;
  return {
    id: catalogId,
    catalogId,
    x: meta.default.x,
    y: meta.default.y,
    rotation: 0,
    flip: false,
  };
}
