// Downloads the CC0 furniture models and PBR textures from Poly Haven (polyhaven.com/license),
// shrinks the textures and records where each came from. The results are committed, so this is
// only run to add or refresh assets: `node scripts/fetch-assets.mjs`. Needs macOS `sips`.
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const models = [
  'sofa_02',
  'sofa_03',
  'ArmChair_01',
  'modern_arm_chair_01',
  'mid_century_lounge_chair',
  'CoffeeTable_01',
  'coffee_table_round_01',
  'Ottoman_01',
  'modern_wooden_cabinet',
  'GothicBed_01',
  'ClassicNightstand_01',
  'painted_wooden_nightstand',
  'electric_stove',
  'dining_table',
  'dining_chair_02',
  'painted_wooden_bench',
  'wooden_stool_01',
  'metal_office_desk',
  'drawer_cabinet',
  'painted_wooden_cabinet',
  'wooden_display_shelves_01',
  'modern_ceiling_lamp_01',
  'Chandelier_01',
  'desk_lamp_arm_01',
  'potted_plant_02',
  'potted_plant_04',
  'ceramic_vase_01',
  'brass_vase_02',
  'wall_clock',
  'ornate_mirror_01',
  'outdoor_table_chair_set_01',
  'planter_box_02',
  'street_lamp_02',
];

const textures = [
  'herringbone_parquet',
  'diagonal_parquet',
  'marble_01',
  'granite_tile',
  'interior_tiles',
  'concrete_floor_02',
  'fabric_pattern_07',
  'hessian_230',
  'factory_brick',
  'grey_plaster_02',
  'metal_plate_02',
];

const headers = { 'User-Agent': 'asset-fetch-script/1.0' };
const get = async (url) => {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response;
};

/** Only plain relative paths are written, whatever the server says. */
const safe = (root, relative) => {
  const target = path.resolve(root, relative);
  if (!target.startsWith(path.resolve(root) + path.sep) || !/^[\w./-]+$/.test(relative)) {
    throw new Error(`Refusing to write ${relative}`);
  }
  return target;
};

async function save(url, file, size) {
  if (!url.startsWith('https://dl.polyhaven.org/')) throw new Error(`Unexpected host: ${url}`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await (await get(url)).arrayBuffer()));
  if (size && /\.jpe?g$/i.test(file)) {
    execFileSync('sips', ['-Z', String(size), '-s', 'formatOptions', '70', file], {
      stdio: 'ignore',
    });
  }
  return (await stat(file)).size;
}

const manifest = [];
const record = async (id, type, bytes) => {
  const info = await (await get(`https://api.polyhaven.com/info/${id}`)).json();
  manifest.push({
    id,
    type,
    name: info.name,
    authors: Object.keys(info.authors ?? {}),
    source: `https://polyhaven.com/a/${id}`,
    licence: 'CC0-1.0',
    attributionRequired: false,
    bytes,
  });
  console.log(type, id, `${Math.round(bytes / 1024)} KB`);
};

for (const id of models) {
  const files = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
  const gltf = files.gltf?.['1k']?.gltf;
  if (!gltf) {
    console.log('no glTF for', id);
    continue;
  }
  const root = path.join('public/models', id);
  let bytes = await save(gltf.url, safe(root, `${id}.gltf`));
  for (const [relative, part] of Object.entries(gltf.include ?? {})) {
    bytes += await save(part.url, safe(root, relative), 512);
  }
  await record(id, 'model', bytes);
}

for (const id of textures) {
  const files = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
  let bytes = 0;
  for (const [key, name] of [
    ['Diffuse', 'color'],
    ['nor_gl', 'normal'],
    ['Rough', 'rough'],
  ]) {
    // Patterned fabrics name their colour maps differently.
    const url = (files[key] ?? (key === 'Diffuse' ? files.col_1 : undefined))?.['1k']?.jpg?.url;
    if (url) bytes += await save(url, safe(path.join('public/textures', id), `${name}.jpg`), 512);
  }
  if (bytes) await record(id, 'texture', bytes);
  else console.log('no maps for', id);
}

await writeFile('public/asset-licences.json', `${JSON.stringify(manifest, null, 2)}\n`);
