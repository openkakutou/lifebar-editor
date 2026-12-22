// TypeScript vocabulary for the JSON of the `lifebar` WASM module's
// `loadSpriteSheet`. Mirrors the `sff` library's Go types
// (`Sprite`/`SpriteGroup`, see the sff repo's sprite.go) field-for-field —
// metadata only, never decoded pixel data (that's what resolveSpritePixels,
// in lifebar-bridge.ts, is for).

/** One sprite's metadata within a sprite sheet — position, size, palette reference. */
export interface Sprite {
  group: number;
  image: number;
  width: number;
  height: number;
  axisX: number;
  axisY: number;
  palette: number;
}

/** A collection of sprites sharing the same group index, in file order. */
export interface SpriteGroup {
  index: number;
  sprites: Sprite[];
}
