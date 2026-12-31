/**
 * Core data contracts.
 *
 * Units: every length is in metres, every area in square metres, every angle in degrees.
 * Plan coordinates: x grows to the right, y grows down the page. Height (z) grows upwards.
 * The 3D view will map plan (x, y, z) to Three.js (x, z, y).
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
  floorId: Id;
  start: Point;
  end: Point;
  thickness: number;
  height: number;
  materialId?: Id;
  /** Left out of the 3D model. */
  hidden?: boolean;
  /** Doors and windows hosted by this wall. Derived; kept in step by the geometry engine. */
  openingIds: Id[];
}

export type RoomType =
  'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'dining' | 'study' | 'hallway' | 'other';

/** Rooms are detected from the walls that enclose them; only the labels are chosen by hand. */
export interface Room {
  id: Id;
  floorId: Id;
  name: string;
  type: RoomType;
  /** Walls bounding the room. A wall shared by two rooms is listed by both. */
  wallIds: Id[];
  /** Internal outline (wall faces), in order. Derived. */
  polygon: Point[];
  /** Net internal area in m². Derived. */
  area: number;
  /** Only when it differs from the floor's ceiling height. */
  ceilingHeight?: number;
  floorMaterialId?: Id;
  /** Finish on the wall faces toward this room, over whatever the walls have. */
  wallMaterialId?: Id;
  ceilingMaterialId?: Id;
  /** Key of the interior preset last applied. */
  style?: string;
  light?: RoomLight;
  hidden?: boolean;
}

export interface RoomLight {
  on: boolean;
  warmth: 'warm' | 'neutral' | 'cool';
  /** 0 to 2, where 1 is normal. */
  brightness: number;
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
  /** Frame and leaf finish. */
  materialId?: Id;
  /** Hides the frame, leaf and glass; the hole in the wall stays. */
  hidden?: boolean;
}

export interface Door extends OpeningBase {
  kind: 'door';
  hinge: 'start' | 'end';
  swing: 'inward' | 'outward';
  style: 'single' | 'double' | 'sliding';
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
  /** Items sharing a group are selected and moved together. */
  groupId?: Id;
}

export interface Material {
  id: Id;
  name: string;
  category:
    | 'paint'
    | 'wood'
    | 'marble'
    | 'granite'
    | 'tile'
    | 'concrete'
    | 'glass'
    | 'metal'
    | 'fabric'
    | 'flooring'
    | 'stone'
    | 'other';
  /** Hex colour of the physical material. This is project data, not a UI design token. */
  color: string;
  roughness: number;
  metalness: number;
  /** Texture set in public/textures. */
  texture?: string;
  /** Metres one repeat of the texture covers. */
  textureScale?: number;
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
  /** 0.3 to 2, where 1 is normal. */
  exposure?: number;
  fieldOfView?: number;
}

/** Stairs from this floor to the one above. */
export interface Stair {
  id: Id;
  /** Middle of the bottom step's front edge. */
  position: Point;
  /** Direction of climb, in degrees clockwise from plan right. */
  rotation: number;
  width: number;
  /** Depth of each tread. */
  going: number;
  /** Straight when absent. */
  shape?: 'straight' | 'l' | 'u' | 'spiral';
  /** How L and U stairs turn: on a flat landing (the default) or on wedge-shaped steps. */
  corner?: 'landing' | 'winder';
  /** Rest landings part way up a straight flight. */
  landings?: number;
  /** Space between the flights of a U, filled with a short middle flight. */
  gap?: number;
  turn?: 'left' | 'right';
  materialId?: Id;
  hidden?: boolean;
}

export interface Roof {
  type: 'none' | 'flat' | 'gable' | 'hip';
  /** Degrees. */
  pitch: number;
  overhang: number;
  materialId?: Id;
}

/** A measurement drawn on the plan between two points. */
export interface Dimension {
  id: Id;
  start: Point;
  end: Point;
  /** Perpendicular distance of the dimension line from the measured points. */
  offset: number;
}

export interface Annotation {
  id: Id;
  position: Point;
  text: string;
}

export interface ReferenceDrawing {
  /** Key of the image in the browser's asset table. */
  assetId: string;
  /** Image size in pixels. */
  width: number;
  height: number;
  metresPerPixel: number;
  /** Where the image's top-left corner sits on the plan. */
  origin: Point;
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
  dimensions: Dimension[];
  annotations: Annotation[];
  stairs?: Stair[];
  /** The imported drawing shown underneath the plan, if this floor was traced from one. */
  reference?: ReferenceDrawing;
}

export interface Project {
  id: Id;
  schemaVersion: 2;
  name: string;
  /** How lengths are shown and typed. Storage is always metres. */
  units: 'metric' | 'imperial';
  createdAt: string;
  updatedAt: string;
  floors: Floor[];
  materials: Material[];
  cameras: Camera[];
  renderSettings: RenderSettings;
  roof?: Roof;
}
