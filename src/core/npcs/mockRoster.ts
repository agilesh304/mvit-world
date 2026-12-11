import * as THREE from 'three';
import type { AvatarLook } from '../characters/avatarMesh';

export interface CampusNPC {
  id: string;
  name: string;
  dept: string;
  year: string;
  club?: string;
  bio: string;
  quote: string;
  homeAnchor: [number, number, number];
  /** 0 = stands at homeAnchor facing `phase` radians */
  roamRadius: number;
  roamSpeed: number;
  phase: number;
  look: AvatarLook;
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

export const MOCK_NPC_ROSTER: CampusNPC[] = [
  {
    id: 'npc-aarav',
    name: 'Aarav Krishnan',
    dept: 'CSE',
    year: 'III Year',
    club: 'FOSS Cell Lead',
    bio: 'Building open-source campus tools and hosting weekend Linux & WebGL workshops.',
    quote: 'Meet by the courtyard steps after 4 PM if you want to test the new build!',
    homeAnchor: [-7.0, 0, 3.4],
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
    bio: 'Sketches campus architecture, runs symposium branding, and curates sunset photo walks.',
    quote: 'Stand right here outside the gate: the Buddha and the crimson rotunda line up dead centre!',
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
    bio: 'Tinkering with ESP32 telemetry nodes and rooftop solar performance loggers.',
    quote: 'Look up: those solar arrays on the main wings power half our lab benches.',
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
    bio: 'Organizes inter-department quizzes and keeps a notebook of campus stories.',
    quote: 'The central Buddha plaza is where every batch takes its first campus photo.',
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
    bio: 'Helps rig sound trusses and event lighting inside the slate-blue vaulted Auditorium.',
    quote: 'Take the back service road behind the Main Block to see the vaulted Auditorium.',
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
    bio: 'Tracks campus microgrid efficiency and coordinates Eco Club tree planting drives.',
    quote: 'The striped lawn beside APJ Space is my favorite spot between labs.',
    homeAnchor: [24.0, 0, 5.6],
    roamRadius: 1.3,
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
    bio: 'Midfielder on the college football squad and organiser for the Sports Ground leagues.',
    quote: 'Save some energy: Pongal games on the Sports Ground are going to be epic.',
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
    bio: 'Choreographs annual day flash mobs and paints festival kolams near the courtyard.',
    quote: 'Watch this ground transform when festival season arrives!',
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
    bio: 'Mentors juniors on systems design, TypeScript, and building real-world demos.',
    quote: 'Keep your architecture modular: future plugins should drop right in.',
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
    bio: 'Plays acoustic guitar at the SW domed gazebo between evening classes.',
    quote: 'The gazebo dome and the terracotta portals catch the evening breeze.',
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
    bio: 'Helps welcome freshmen at the main gate and coordinates blood donation camps.',
    quote: 'Welcome to MVIT! Step right through the gate towards the Buddha courtyard.',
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
    bio: 'Always hunting for symmetrical frames along the crescent steps and APJ Space.',
    quote: 'Stand between the black frames here and the whole Main Block lines up inside them.',
    homeAnchor: [35.47, 0.6, 0.51],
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
    bio: 'Swaps paperbacks with anyone who stops by the park benches after class.',
    quote: 'The flower beds in the park are at their best just after the rains.',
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
    bio: 'Keeps a running list of the egrets and kingfishers that visit the campus pond.',
    quote: 'Walk slowly by the pond and you might spot a kingfisher on the far bank.',
    homeAnchor: [-2.6, 0, -88.4],
    roamRadius: 1.0,
    roamSpeed: 0.4,
    phase: 2.0,
    look: { shirt: '#6b8f9c', trouser: '#4b4538', hair: '#211b19', skin: '#a8714b', hairStyle: 'crop', backpack: true, kurta: false },
  },
];
