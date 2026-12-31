/** The furniture on a floor. A selected item can be dragged across it. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import {
  BoxGeometry,
  EdgesGeometry,
  Plane,
  Raycaster,
  Vector2,
  Vector3,
  type Object3D,
} from 'three';
import { findAsset } from '@/assets/catalogue';
import { snapToWall } from '@/geometry/furniture';
import { furnitureObject } from '@/rendering/furniture-object';
import type { Floor, FurnitureItem, Material, Point, Project } from '@/shared/models/types';
import { findMaterial } from '../catalogue';

/** Where a screen position meets the horizontal plane at `height`, in plan coordinates. */
export function usePlanPoint() {
  const get = useThree((s) => s.get);
  return useMemo(() => {
    const ray = new Raycaster();
    return (clientX: number, clientY: number, height: number): Point | null => {
      const { camera, gl } = get();
      const box = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(
        new Vector2(
          ((clientX - box.left) / box.width) * 2 - 1,
          -((clientY - box.top) / box.height) * 2 + 1,
        ),
        camera,
      );
      const hit = ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -height), new Vector3());
      return hit ? { x: hit.x, y: hit.z } : null;
    };
  }, [get]);
}

function Piece({
  item,
  material,
  selected,
  colours,
  onPointerDown,
  onClick,
}: {
  item: FurnitureItem;
  material: Material | undefined;
  selected: boolean;
  colours: { primary: string; primaryText: string };
  onPointerDown: (event: ThreeEvent<PointerEvent>) => void;
  onClick: (event: ThreeEvent<MouseEvent>) => void;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const [object, setObject] = useState<Object3D | null>(null);
  const [failed, setFailed] = useState(false);
  const { width, depth, height } = item.size;

  useEffect(() => {
    let current = true;
    const asset = findAsset(item.catalogueKey);
    if (!asset) return;
    furnitureObject(asset, { width, depth, height }, material).then(
      (made) => {
        if (!current) return;
        setObject(made);
        invalidate();
      },
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [item.catalogueKey, width, depth, height, material, invalidate]);

  useEffect(() => invalidate(), [object, item.position, item.rotation, selected, invalidate]);

  const outline = useMemo(
    () => new EdgesGeometry(new BoxGeometry(width, height, depth)),
    [width, height, depth],
  );
  useEffect(() => () => outline.dispose(), [outline]);

  return (
    <group
      position={[item.position.x, item.position.z, item.position.y]}
      rotation={[0, (-item.rotation * Math.PI) / 180, 0]}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      {object && <primitive object={object} />}
      {/* A model that can't be downloaded still takes up its space. */}
      {failed && (
        <mesh position={[0, height / 2, 0]}>
          <boxGeometry args={[width, height, depth]} />
          <meshStandardMaterial color="#8d8a86" transparent opacity={0.5} />
        </mesh>
      )}
      {selected && (
        <>
          {/* An amber patch on the floor, which shows around the item from any angle above. */}
          <mesh
            position={[0, 0.006, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={() => null}
            renderOrder={1}
          >
            <planeGeometry args={[width + 0.3, depth + 0.3]} />
            <meshBasicMaterial color={colours.primary} toneMapped={false} />
          </mesh>
          <mesh position={[0, height / 2, 0]} raycast={() => null}>
            <boxGeometry args={[width + 0.01, height + 0.01, depth + 0.01]} />
            <meshBasicMaterial
              color={colours.primary}
              transparent
              opacity={0.3}
              depthWrite={false}
            />
          </mesh>
          <lineSegments geometry={outline} position={[0, height / 2, 0]} renderOrder={2}>
            <lineBasicMaterial color={colours.primaryText} depthTest={false} />
          </lineSegments>
        </>
      )}
    </group>
  );
}

export function Furniture({
  floor,
  project,
  selection,
  colours,
  hideOverhead,
  onSelect,
  onMove,
}: {
  floor: Floor;
  project: Project;
  selection: ReadonlySet<string>;
  colours: { primary: string; primaryText: string };
  /** Leaves out what hangs from a ceiling that isn't shown. */
  hideOverhead: boolean;
  onSelect: (id: string, add: boolean) => void;
  onMove: (floorId: string, id: string, position: Point, rotation: number) => void;
}) {
  const planPoint = usePlanPoint();
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const [dragged, setDragged] = useState<FurnitureItem | null>(null);
  const stop = useRef<() => void>(undefined);
  useEffect(() => () => stop.current?.(), []);

  const press = (item: FurnitureItem) => (event: ThreeEvent<PointerEvent>) => {
    if (event.button !== 0 || !selection.has(item.id)) return;
    event.stopPropagation();
    const height = floor.elevation + item.position.z;
    const grab = planPoint(event.clientX, event.clientY, height);
    if (!grab) return;
    const controls = get().controls as { enabled: boolean } | null;
    if (controls) controls.enabled = false;
    let latest: FurnitureItem | null = null;
    const move = (e: PointerEvent) => {
      const at = planPoint(e.clientX, e.clientY, height);
      if (!at || Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 4) return;
      const wanted = {
        x: item.position.x + at.x - grab.x,
        y: item.position.y + at.y - grab.y,
      };
      const snapped = snapToWall(floor, { ...item, position: wanted });
      latest = {
        ...item,
        position: { ...snapped.position, z: item.position.z },
        rotation: snapped.rotation,
      };
      setDragged(latest);
    };
    const up = () => {
      stop.current?.();
      if (latest) onMove(floor.id, item.id, latest.position, latest.rotation);
      setDragged(null);
    };
    stop.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (controls) controls.enabled = true;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    gl.domElement.focus();
  };

  return (
    <group position={[0, floor.elevation, 0]}>
      {floor.furniture.map((item) => {
        if (hideOverhead && findAsset(item.catalogueKey)?.mount === 'ceiling') return null;
        return (
          <Piece
            key={item.id}
            item={dragged?.id === item.id ? dragged : item}
            material={item.materialId ? findMaterial(project, item.materialId) : undefined}
            selected={selection.has(item.id)}
            colours={colours}
            onPointerDown={press(item)}
            onClick={(event) => {
              event.stopPropagation();
              if (event.delta <= 4) onSelect(item.id, event.shiftKey);
            }}
          />
        );
      })}
    </group>
  );
}
