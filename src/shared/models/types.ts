/**
 * Core data contracts.
 *
 * Units: every length is in millimetres, every angle in degrees.
 * Plan coordinates: x grows to the right, y grows down the page. Height (z) grows upwards.
 * The 3D view will map plan (x, y, z) to Three.js (x, z, y), scaled to metres.
 */

export type Id = string;

export interface Point {
  x: number;
  y: number;
}

export interface Point3 extends Point {
  z: number;
}

export interface Wall {
  id: Id;
  start: Point;
  end: Point;
  thickness: number;
  height: number;
  materialId?: Id;
}

export type RoomType =
  'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'dining' | 'study' | 'hallway' | 'other';

export interface Room {
  id: Id;
  name: string;
  type: RoomType;
  /** Walls bounding the room. A wall shared by two rooms is listed by both. */
  wallIds: Id[];
  /** Internal outline, in order. */
  polygon: Point[];
  floorMaterialId?: Id;
}

interface OpeningBase {
  id: Id;
  wallId: Id;
  /** Distance from the wall's start point to the near edge of the opening. */
  offset: number;
  width: number;
  height: number;
  /** Height of the bottom of the opening above the floor. */
  sillHeight: number;
}

export interface Door extends OpeningBase {
  kind: 'door';
  hinge: 'start' | 'end';
  swing: 'inward' | 'outward';
}

export interface Window extends OpeningBase {
  kind: 'window';
  style: 'fixed' | 'casement' | 'sliding';
}

export type Opening = Door | Window;

export interface FurnitureItem {
  id: Id;
  roomId?: Id;
  /** Key into the asset catalogue (see src/assets). */
  catalogueKey: string;
  name: string;
  position: Point3;
  rotation: number;
  size: { width: number; depth: number; height: number };
  materialId?: Id;
}

export interface Material {
  id: Id;
  name: string;
  category: 'paint' | 'wood' | 'tile' | 'stone' | 'fabric' | 'metal' | 'glass' | 'other';
  /** Hex colour of the physical material. This is project data, not a UI design token. */
  color: string;
  roughness: number;
  metalness: number;
}

export interface Camera {
  id: Id;
  name: string;
  floorId: Id;
  position: Point3;
  target: Point3;
  fieldOfView: number;
}

export interface RenderSettings {
  quality: 'draft' | 'standard' | 'high';
  width: number;
  height: number;
  /** Hour of the day, 0 to 24, used to place the sun. */
  timeOfDay: number;
  shadows: boolean;
}

export interface Floor {
  id: Id;
  name: string;
  /** 0 is the ground floor; negative values are basements. */
  level: number;
  /** Height of this floor above ground level. */
  elevation: number;
  ceilingHeight: number;
  walls: Wall[];
  rooms: Room[];
  openings: Opening[];
  furniture: FurnitureItem[];
}

export interface Project {
  id: Id;
  schemaVersion: 1;
  name: string;
  createdAt: string;
  updatedAt: string;
  floors: Floor[];
  materials: Material[];
  cameras: Camera[];
  renderSettings: RenderSettings;
}
