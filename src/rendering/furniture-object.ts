/**
 * A furniture item as a three.js object, standing on y = 0 and centred on x and z, with its
 * front toward +z. No React, so the viewport and the library thumbnails share it.
 */
import {
  Box3,
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type Object3D,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Asset } from '@/assets/catalogue';
import { builders, type Finish, type Size } from '@/assets/parts';
import type { Material } from '@/shared/models/types';
import { loadMaps } from './textures';

/** Physical colours of the materials in built furniture, not interface colours. */
const finishes: Record<Finish, { color: string; roughness: number; metalness?: number }> = {
  primary: { color: '#b9a48a', roughness: 0.8 },
  secondary: { color: '#6f5d4b', roughness: 0.7 },
  white: { color: '#eeece7', roughness: 0.35 },
  dark: { color: '#33312f', roughness: 0.6 },
  metal: { color: '#c3c6ca', roughness: 0.3, metalness: 0.85 },
  glass: { color: '#cfe3ec', roughness: 0.05 },
  light: { color: '#fff3d6', roughness: 0.9 },
  leaf: { color: '#5c7a45', roughness: 0.9 },
};

export function surfaceMaterial(material: Material): MeshStandardMaterial {
  const made = new MeshStandardMaterial({
    color: material.color,
    roughness: material.roughness,
    metalness: material.metalness,
  });
  if (material.texture) {
    const { maps, ready } = loadMaps(material.texture);
    void ready.then(() => {
      Object.assign(made, maps, { roughness: 1 });
      made.needsUpdate = true;
    });
  }
  return made;
}

function built(asset: Asset, size: Size, chosen: Material | undefined): Group {
  const group = new Group();
  const materials = new Map<Finish, MeshStandardMaterial>();
  const materialFor = (finish: Finish) => {
    let found = materials.get(finish);
    if (!found) {
      if (finish === 'primary' && chosen) {
        found = surfaceMaterial(chosen);
      } else {
        const { color, roughness, metalness = 0 } = finishes[finish];
        found = new MeshStandardMaterial({ color, roughness, metalness });
        if (finish === 'glass') Object.assign(found, { transparent: true, opacity: 0.3 });
        if (finish === 'light') {
          found.emissive = new Color(color);
          found.emissiveIntensity = 0.7;
        }
      }
      materials.set(finish, found);
    }
    return found;
  };
  for (const solid of builders[asset.build ?? 'table'](size)) {
    const [w, h, d] = solid.size;
    const geometry =
      solid.shape === 'box'
        ? new BoxGeometry(w, h, d)
        : new CylinderGeometry(0.5, 0.5, h, 24).scale(w, 1, d);
    const mesh = new Mesh(geometry, materialFor(solid.finish));
    mesh.position.set(...solid.at);
    mesh.castShadow = solid.finish !== 'glass' && solid.finish !== 'light';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

const loader = new GLTFLoader();
const models = new Map<string, Promise<Object3D>>();

function load(id: string): Promise<Object3D> {
  let found = models.get(id);
  if (!found) {
    found = loader
      .loadAsync(`${import.meta.env.BASE_URL}models/${id}/${id}.gltf`)
      .then((gltf) => gltf.scene);
    // A failed download can be tried again.
    found.catch(() => models.delete(id));
    models.set(id, found);
  }
  return found;
}

async function downloaded(asset: Asset, size: Size, chosen: Material | undefined) {
  const source = await load(asset.model as string);
  const model = source.clone(true);
  model.rotation.y = ((asset.turn ?? 0) * Math.PI) / 180;
  const turned = new Group().add(model);
  const box = new Box3().setFromObject(turned);
  const natural = box.getSize(new Vector3());
  const centre = box.getCenter(new Vector3());
  turned.position.set(-centre.x, -box.min.y, -centre.z);
  const override = chosen ? surfaceMaterial(chosen) : undefined;
  turned.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    node.castShadow = true;
    node.receiveShadow = true;
    if (override) node.material = override;
  });
  const sized = new Group().add(turned);
  sized.scale.set(size.width / natural.x, size.height / natural.y, size.depth / natural.z);
  return sized;
}

export function furnitureObject(asset: Asset, size: Size, chosen?: Material): Promise<Object3D> {
  return asset.model
    ? downloaded(asset, size, chosen)
    : Promise.resolve(built(asset, size, chosen));
}
