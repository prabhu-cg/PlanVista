/** Texture maps, loaded once and shared by every surface that uses them. */
import { RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three';

export interface Maps {
  map: Texture;
  normalMap: Texture;
  roughnessMap: Texture;
}

const loader = new TextureLoader();
const cache = new Map<string, { maps: Maps; ready: Promise<void> }>();

export function loadMaps(id: string) {
  let entry = cache.get(id);
  if (!entry) {
    const waits: Promise<unknown>[] = [];
    const load = (name: string) => {
      const texture = new Texture();
      waits.push(
        loader.loadAsync(`${import.meta.env.BASE_URL}textures/${id}/${name}.jpg`).then((loaded) => {
          texture.image = loaded.image;
          texture.needsUpdate = true;
        }),
      );
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.anisotropy = 8;
      return texture;
    };
    const maps = { map: load('color'), normalMap: load('normal'), roughnessMap: load('rough') };
    maps.map.colorSpace = SRGBColorSpace;
    entry = { maps, ready: Promise.all(waits).then(() => undefined) };
    cache.set(id, entry);
  }
  return entry;
}
