import { useEffect, useMemo, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { BufferGeometry, DoubleSide, EdgesGeometry, Float32BufferAttribute } from 'three';
import { loadMaps, type Maps } from '@/rendering/textures';
import type { Material, Project } from '@/shared/models/types';
import { findMaterial } from '../catalogue';
import type { Part } from '../generate';

/** Texture coordinates in metres, projected along whichever axis each face looks down. */
function uvs(part: Part, project: Project) {
  const uv = new Float32Array((part.positions.length / 3) * 2);
  for (const group of part.groups) {
    const scale = findMaterial(project, part.materials[group.surface] ?? '').textureScale ?? 1;
    for (let i = group.start; i < group.start + group.count; i++) {
      const [x = 0, y = 0, z = 0] = part.positions.slice(i * 3, i * 3 + 3);
      const [nx = 0, ny = 0, nz = 0] = part.normals.slice(i * 3, i * 3 + 3);
      const flat = Math.abs(ny) > 0.7;
      const alongZ = !flat && Math.abs(nx) > Math.abs(nz);
      uv[i * 2] = (alongZ ? z : x) / scale;
      uv[i * 2 + 1] = (flat ? z : y) / scale;
    }
  }
  return uv;
}

function useMaps(id: string | undefined): Maps | null {
  const invalidate = useThree((s) => s.invalidate);
  const [ready, setReady] = useState<string>();
  useEffect(() => {
    if (!id) return;
    let current = true;
    void loadMaps(id).ready.then(() => {
      if (!current) return;
      setReady(id);
      invalidate();
    });
    return () => {
      current = false;
    };
  }, [id, invalidate]);
  return id && ready === id ? loadMaps(id).maps : null;
}

function Surface({
  index,
  material,
  textures,
  glass,
  selected,
  tinted,
  highlight,
}: {
  index: number;
  material: Material;
  textures: boolean;
  glass: boolean;
  selected: boolean;
  /** Marked as selected while still showing its finish. */
  tinted: boolean;
  highlight: string;
}) {
  const maps = useMaps(textures && !selected ? material.texture : undefined);
  const clear = glass || material.category === 'glass';
  return (
    <meshStandardMaterial
      // A material gaining or losing maps has to be compiled again.
      key={maps ? material.texture : 'plain'}
      attach={`material-${index}`}
      color={selected ? highlight : glass ? '#9fc4d8' : material.color}
      roughness={maps ? 1 : material.roughness}
      metalness={material.metalness}
      {...maps}
      emissive={tinted ? highlight : '#000000'}
      emissiveIntensity={tinted ? 0.18 : 0}
      transparent={clear}
      opacity={clear ? (selected ? 0.6 : 0.35) : 1}
      side={clear ? DoubleSide : 0}
      // Faces that lie together (mitres) shouldn't shimmer.
      polygonOffset
      polygonOffsetFactor={1}
    />
  );
}

export function PartMesh({
  part,
  project,
  textures,
  selected,
  colours,
  onSelect,
}: {
  part: Part;
  project: Project;
  textures: boolean;
  selected: boolean;
  colours: { primary: string; primaryText: string };
  onSelect: (id: string, add: boolean) => void;
}) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(part.positions, 3));
    g.setAttribute('normal', new Float32BufferAttribute(part.normals, 3));
    g.setAttribute('uv', new Float32BufferAttribute(uvs(part, project), 2));
    part.groups.forEach((group, i) => g.addGroup(group.start, group.count, i));
    return g;
    // Texture scale comes from the material, so a new material list means new coordinates.
  }, [part, project]);
  const edges = useMemo(
    () => (selected ? new EdgesGeometry(geometry, 25) : null),
    [geometry, selected],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => edges?.dispose(), [edges]);

  const glass = part.kind === 'glass';
  // A selected room keeps its finishes in view, since they're what's being chosen.
  const roomSurface = part.kind === 'room' || part.kind === 'ceiling';
  const click = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    // A drag that turns the view isn't a click.
    if (event.delta > 4) return;
    onSelect(part.kind === 'slab' || part.kind === 'roof' ? '' : part.id, event.shiftKey);
  };

  return (
    <group>
      <mesh geometry={geometry} onClick={click} castShadow={!glass} receiveShadow={!glass}>
        {part.groups.map((group, i) => (
          <Surface
            key={`${group.surface}-${i}`}
            index={i}
            material={findMaterial(project, part.materials[group.surface] ?? '')}
            textures={textures}
            glass={glass}
            selected={selected && !roomSurface}
            tinted={selected && roomSurface}
            highlight={colours.primary}
          />
        ))}
      </mesh>
      {edges && (
        <lineSegments geometry={edges} renderOrder={1}>
          <lineBasicMaterial color={colours.primaryText} depthTest={false} />
        </lineSegments>
      )}
    </group>
  );
}
