import * as THREE from 'three';
import type { AvatarLook } from '../characters/avatarMesh';
import { RIVAL_SPOT, RIVAL_YAW } from '../world/penBench';
import { ANNA_SPOT, REGULAR_SPOT, type WindowId } from '../world/spots';

/** What each student says lives in src/core/copy/dictionary.ts, keyed by `id` */
export interface CampusNPC {
  id: string;
  name: string;
  dept: string;
  year: string;
  club?: string;
  homeAnchor: [number, number, number];
  /** 0 = stands at homeAnchor facing `phase` radians */
  roamRadius: number;
  roamSpeed: number;
  phase: number;
  look: AvatarLook;
  /** Opens this window instead of a student profile, and is never the one you "talk to": the place they stand at has its own button */
  opens?: WindowId;
}

/** Students further from the camera than this are a few pixels tall: skip them */
export const NPC_DRAW_DISTANCE = 60;

const _body = new THREE.Sphere(new THREE.Vector3(), 1.3);
/** Is the student close enough to the camera, and inside the picture, to be worth drawing? */
export function npcInView(npc: CampusNPC, x: number, z: number, camera: THREE.Vector3, frustum: THREE.Frustum): boolean {
  _body.center.set(x, npc.homeAnchor[1] + 0.8, z);
  const d = camera.distanceTo(_body.center);
  // closer than arm's length the camera would look through the inside of their head
  return d > 0.75 && d < NPC_DRAW_DISTANCE && frustum.intersectsSphere(_body);
}

export interface NpcPose {
  x: number;
  z: number;
  yaw: number;
  /** 0 standing .. 1 full stride */
  stride: number;
  phase: number;
}

/** Where a student is at time t: a slow loop round their home spot with short pauses */
export function npcPose(npc: CampusNPC, t: number, out: NpcPose): NpcPose {
  const [hx, , hz] = npc.homeAnchor;
  if (npc.roamRadius < 0.05) {
    out.x = hx;
    out.z = hz;
    out.yaw = npc.phase;
    out.stride = 0;
    out.phase = 0;
    return out;
  }
  // Angle advances with a wobble whose slope reaches zero: walk, linger, walk on
  const w = 0.42;
  const ang = npc.phase + npc.roamSpeed * (t + Math.sin(t * w + npc.phase) / w);
  const pace = 1 + Math.cos(t * w + npc.phase); // 0..2
  out.x = hx + Math.cos(ang) * npc.roamRadius;
  out.z = hz + Math.sin(ang) * npc.roamRadius;
  out.yaw = Math.atan2(-Math.sin(ang), Math.cos(ang));
  out.stride = Math.min(0.7, pace * npc.roamRadius * npc.roamSpeed * 0.9);
  out.phase = ((ang - npc.phase) * npc.roamRadius * Math.PI * 2) / 1.05;
  return out;
}

/** Stands at the rival's end of the Pen Fight bench and waves people over (greeter.ts) */
export const CHALLENGER_ID = 'npc-bala';

export const MOCK_NPC_ROSTER: CampusNPC[] = [
  {
    id: CHALLENGER_ID,
    name: 'Bala Murugan',
    dept: 'MECH',
    year: 'I Year',
    club: 'Last Bench Association',
    homeAnchor: [RIVAL_SPOT[0], RIVAL_SPOT[1] - 0.04, RIVAL_SPOT[2]],
    roamRadius: 0,
    roamSpeed: 0,
    phase: RIVAL_YAW,
    look: { shirt: '#f0b91c', trouser: '#2c3a55', hair: '#1c1816', skin: '#a06d49', hairStyle: 'part', backpack: false, kurta: false },
    opens: 'pens',
  },
  {
    id: 'npc-aarav',
    name: 'Aarav Krishnan',
    dept: 'CSE',
    year: 'III Year',
    club: 'FOSS Cell Lead',
    homeAnchor: [-7.1, 0, 0.9],
    roamRadius: 1.2,
    roamSpeed: 0.5,
    phase: 0.2,
    look: { shirt: '#2d6a9f', trouser: '#2f3745', hair: '#231f20', skin: '#b67d55', hairStyle: 'part', backpack: true, kurta: false },
  },
  {
    id: 'npc-divya',
    name: 'Divya Bharathi',
    dept: 'AI&DS',
    year: 'IV Year',
    club: 'Design & Motion Guild',
    homeAnchor: [-2.3, 0, 15.2],
    roamRadius: 0,
    roamSpeed: 0,
    phase: 0.75,
    look: { shirt: '#c74b50', trouser: '#3a3f52', hair: '#1f1918', skin: '#c48d66', hairStyle: 'wavy', backpack: false, kurta: true },
  },
  {
    id: 'npc-karthik',
    name: 'Karthik Raja',
    dept: 'ECE',
    year: 'III Year',
    club: 'Robotics & IoT Lab',
    homeAnchor: [-5.6, 0, -8.4],
    roamRadius: 1.3,
    roamSpeed: 0.45,
    phase: 2.3,
    look: { shirt: '#e08e36', trouser: '#4a4335', hair: '#26211e', skin: '#8f5c3c', hairStyle: 'crop', backpack: true, kurta: false },
  },
  {
    id: 'npc-meera',
    name: 'Meera Sundaram',
    dept: 'IT',
    year: 'II Year',
    club: 'Quiz & Lit Society',
    homeAnchor: [7.2, 0, -1.4],
    roamRadius: 1.0,
    roamSpeed: 0.5,
    phase: 3.1,
    look: { shirt: '#3f8f7b', trouser: '#31414a', hair: '#211c1a', skin: '#b47a52', hairStyle: 'bun', backpack: true, kurta: true },
  },
  {
    id: 'npc-rohit',
    name: 'Rohit Varma',
    dept: 'MECH',
    year: 'IV Year',
    club: 'SAE & Auditorium Crew',
    homeAnchor: [15.0, 0, -61.4],
    roamRadius: 1.7,
    roamSpeed: 0.45,
    phase: 0.9,
    look: { shirt: '#56647a', trouser: '#2b2f36', hair: '#1d1b1a', skin: '#9c6a47', hairStyle: 'crop', backpack: false, kurta: false },
  },
  {
    id: 'npc-nivedha',
    name: 'Nivedha S.',
    dept: 'EEE',
    year: 'III Year',
    club: 'Green Energy Cell',
    homeAnchor: [15.2, 0, -1.6],
    roamRadius: 1.1,
    roamSpeed: 0.48,
    phase: 4.0,
    look: { shirt: '#4e8a48', trouser: '#e3ddcf', hair: '#1f1a18', skin: '#a8714b', hairStyle: 'wavy', backpack: false, kurta: true },
  },
  {
    id: 'npc-sanjay',
    name: 'Sanjay Natarajan',
    dept: 'CSE',
    year: 'II Year',
    club: 'Sports Council',
    homeAnchor: [24.0, 0, -114.0],
    roamRadius: 3.0,
    roamSpeed: 0.5,
    phase: 1.8,
    look: { shirt: '#d95d39', trouser: '#20242c', hair: '#221e1c', skin: '#8a5a3b', hairStyle: 'crop', backpack: false, kurta: false },
  },
  {
    id: 'npc-priya',
    name: 'Priyadharshini M.',
    dept: 'AI&DS',
    year: 'III Year',
    club: 'Cultural Wing',
    homeAnchor: [13.0, 0, -109.0],
    roamRadius: 2.0,
    roamSpeed: 0.42,
    phase: 5.1,
    look: { shirt: '#9b4d8c', trouser: '#d9c79c', hair: '#1c1716', skin: '#b67d55', hairStyle: 'bun', backpack: false, kurta: true },
  },
  {
    id: 'npc-vignesh',
    name: 'Vigneshwaran K.',
    dept: 'IT',
    year: 'IV Year',
    club: 'Placement Prep Circle',
    homeAnchor: [37.1, 0, -8.5],
    roamRadius: 0.8,
    roamSpeed: 0.5,
    phase: 2.7,
    look: { shirt: '#3a5fa0', trouser: '#3a3f4b', hair: '#24201e', skin: '#a06d49', hairStyle: 'part', backpack: true, kurta: false },
  },
  {
    id: 'npc-ananya',
    name: 'Ananya Ramesh',
    dept: 'ECE',
    year: 'II Year',
    club: 'Music & Acoustic Club',
    homeAnchor: [-20.4, 0, 20.6],
    roamRadius: 0,
    roamSpeed: 0,
    phase: -1.95,
    look: { shirt: '#c9882c', trouser: '#3d3a4c', hair: '#201a18', skin: '#c48d66', hairStyle: 'wavy', backpack: false, kurta: false },
  },
  {
    id: 'npc-harish',
    name: 'Harish Babu',
    dept: 'MECH',
    year: 'III Year',
    club: 'NSS Volunteer',
    homeAnchor: [2.7, 0, 14.4],
    roamRadius: 0,
    roamSpeed: 0,
    phase: -0.35,
    look: { shirt: '#357a8a', trouser: '#35302b', hair: '#1e1a18', skin: '#935f3e', hairStyle: 'part', backpack: false, kurta: false },
  },
  {
    id: 'npc-kavya',
    name: 'Kavya Venkatesh',
    dept: 'CSE',
    year: 'I Year',
    club: 'Photography Club',
    homeAnchor: [35.5, 0, -3.95],
    roamRadius: 0,
    roamSpeed: 0.5,
    phase: 3.7,
    look: { shirt: '#b84a62', trouser: '#39414f', hair: '#1e1918', skin: '#ba8259', hairStyle: 'bun', backpack: true, kurta: false },
  },
  {
    id: 'npc-keerthana',
    name: 'Keerthana Iyer',
    dept: 'EEE',
    year: 'II Year',
    club: 'Reading Circle',
    homeAnchor: [11.2, 0, 41.2],
    roamRadius: 1.1,
    roamSpeed: 0.45,
    phase: 1.1,
    look: { shirt: '#d7a53c', trouser: '#2f4550', hair: '#1d1817', skin: '#b67d55', hairStyle: 'wavy', backpack: false, kurta: true },
  },
  {
    id: 'npc-imran',
    name: 'Imran Basheer',
    dept: 'AI&DS',
    year: 'III Year',
    club: 'Birding Club',
    homeAnchor: [-2.6, 0, -88.4],
    roamRadius: 1.0,
    roamSpeed: 0.4,
    phase: 2.0,
    look: { shirt: '#6b8f9c', trouser: '#4b4538', hair: '#211b19', skin: '#a8714b', hairStyle: 'crop', backpack: true, kurta: false },
  },
  {
    id: 'npc-anna',
    name: 'Anna',
    dept: 'Small Canteen',
    year: '',
    homeAnchor: ANNA_SPOT,
    roamRadius: 0,
    roamSpeed: 0,
    phase: Math.PI / 2 + 0.1,
    look: { shirt: '#e9e2cf', trouser: '#5a4632', hair: '#2a2624', skin: '#8a5a3b', hairStyle: 'part', backpack: false, kurta: false },
    opens: 'canteen',
  },
  {
    id: 'npc-tamizh',
    name: 'Tamizh Selvan',
    dept: 'CSE',
    year: 'II Year',
    club: 'Canteen Regular',
    homeAnchor: REGULAR_SPOT,
    roamRadius: 0,
    roamSpeed: 0,
    phase: 0.9,
    look: { shirt: '#5b7f4a', trouser: '#2c313a', hair: '#1d1a18', skin: '#a06d49', hairStyle: 'crop', backpack: true, kurta: false },
  },
];
