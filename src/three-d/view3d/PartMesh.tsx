import { useEffect, useMemo } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import { BufferGeometry, DoubleSide, EdgesGeometry, Float32BufferAttribute } from 'three';
import type { Project } from '@/shared/models/types';
import { findMaterial } from '../catalogue';
import type { Part } from '../generate';

export function PartMesh({
  part,
  project,
  selected,
  colours,
  onSelect,
}: {
  part: Part;
  project: Project;
  selected: boolean;
  colours: { primary: string; primaryText: string };
  onSelect: (id: string, add: boolean) => void;
}) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(part.positions, 3));
    g.setAttribute('normal', new Float32BufferAttribute(part.normals, 3));
    part.groups.forEach((group, i) => g.addGroup(group.start, group.count, i));
    return g;
  }, [part]);
  const edges = useMemo(
    () => (selected ? new EdgesGeometry(geometry, 25) : null),
    [geometry, selected],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => edges?.dispose(), [edges]);

  const glass = part.kind === 'glass';
  const click = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    // A drag that turns the view isn't a click.
    if (event.delta > 4) return;
    onSelect(part.kind === 'slab' || part.kind === 'roof' ? '' : part.id, event.shiftKey);
  };

  return (
    <group>
      <mesh geometry={geometry} onClick={click}>
        {part.groups.map((group, i) => {
          const material = findMaterial(project, part.materials[group.surface] ?? '');
          return (
            <meshStandardMaterial
              key={`${group.surface}-${i}`}
              attach={`material-${i}`}
              color={selected ? colours.primary : glass ? '#9fc4d8' : material.color}
              roughness={material.roughness}
              metalness={material.metalness}
              transparent={glass}
              opacity={glass ? (selected ? 0.6 : 0.35) : 1}
              side={glass ? DoubleSide : 0}
              // Faces that lie together (mitres) shouldn't shimmer.
              polygonOffset
              polygonOffsetFactor={1}
            />
          );
        })}
      </mesh>
      {edges && (
        <lineSegments geometry={edges} renderOrder={1}>
          <lineBasicMaterial color={colours.primaryText} depthTest={false} />
        </lineSegments>
      )}
    </group>
  );
}
