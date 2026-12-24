import * as THREE from 'three';
/** 3D props by name. Empty here, so every prop falls back to its flat drawing in art/scenery.ts. */
export const MODELS: Record<string, (v: number, biome: string) => THREE.Group> = {};
