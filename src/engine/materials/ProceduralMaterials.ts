import * as THREE from 'three';
import type { MaterialPresetId } from '../../domain/scene/types';
import type { ResourceRegistry } from '../resources/ResourceRegistry';

export interface MaterialPresetMeta {
  id: MaterialPresetId;
  label: string;
}

export const MATERIAL_PRESET_LIST: MaterialPresetMeta[] = [
  { id: 'asphalt', label: 'أسفلت' },
  { id: 'tileLight', label: 'بلاط' },
  { id: 'grass', label: 'عشب' },
  { id: 'carbon', label: 'كاربون' },
  { id: 'brushed', label: 'معدن مصقول' },
  { id: 'marbleWhite', label: 'رخام' },
  { id: 'woodOak', label: 'خشب' },
  { id: 'waterFlow', label: 'ماء متحرك' },
  { id: 'glass', label: 'زجاج' },
];

function makeCanvasTexture(
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  size = 256,
  repeat = 2
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createProceduralMaterial(
  preset: MaterialPresetId,
  registry: ResourceRegistry
): { material: THREE.MeshStandardMaterial; animatedTexture?: THREE.CanvasTexture } {
  if (preset === 'glass') {
    const material = registry.register(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        roughness: 0.08,
        metalness: 0.65,
        transparent: true,
        opacity: 0.45,
      })
    );
    return { material };
  }

  let map: THREE.CanvasTexture;
  let roughness = 0.65;
  let metalness = 0.1;
  let animatedTexture: THREE.CanvasTexture | undefined;

  switch (preset) {
    case 'asphalt':
      roughness = 0.9;
      metalness = 0.04;
      map = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#2a2d34';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 4500; i++) {
          const g = 32 + Math.floor(Math.random() * 34);
          ctx.fillStyle = `rgb(${g},${g},${g + 3})`;
          ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
        }
      }, 256, 3);
      break;
    case 'tileLight':
      roughness = 0.42;
      metalness = 0.08;
      map = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#d4dae2';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        const step = s / 4;
        for (let i = 0; i <= 4; i++) {
          ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, s); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(s, i * step); ctx.stroke();
        }
      }, 256, 2);
      break;
    case 'grass':
      roughness = 0.94;
      metalness = 0.0;
      map = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#2d7a3e';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 3500; i++) {
          const g = 90 + Math.floor(Math.random() * 85);
          ctx.fillStyle = `rgb(${28 + Math.floor(Math.random() * 25)},${g},${28 + Math.floor(Math.random() * 20)})`;
          ctx.fillRect(Math.random() * s, Math.random() * s, 2, 4);
        }
      }, 256, 2);
      break;
    case 'carbon':
      roughness = 0.34;
      metalness = 0.38;
      map = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#181b22';
        ctx.fillRect(0, 0, s, s);
        const step = 16;
        for (let y = 0; y < s; y += step) {
          for (let x = 0; x < s; x += step) {
            ctx.fillStyle = ((x / step + y / step) % 2 === 0) ? '#2f3542' : '#11141a';
            ctx.fillRect(x, y, step, step);
          }
        }
      }, 128, 4);
      break;
    case 'brushed':
      roughness = 0.28;
      metalness = 0.88;
      map = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#9aa3b2';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y++) {
          const v = 135 + Math.floor(Math.random() * 45);
          ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
          ctx.fillRect(0, y, s, 1);
        }
      }, 256, 2);
      break;
    case 'marbleWhite':
      roughness = 0.22;
      metalness = 0.08;
      map = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#eef1f5';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = 'rgba(100,116,139,0.28)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          let x = Math.random() * s, y = 0;
          ctx.moveTo(x, y);
          while (y < s) { y += 22; x += (Math.random() - 0.5) * 30; ctx.lineTo(x, y); }
          ctx.stroke();
        }
      }, 256, 1);
      break;
    case 'woodOak':
      roughness = 0.72;
      metalness = 0.02;
      map = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#a67c52';
        ctx.fillRect(0, 0, s, s);
        for (let y = 0; y < s; y += 3) {
          const d = Math.floor(Math.sin(y * 0.08) * 18 + Math.random() * 14);
          ctx.fillStyle = `rgb(${156 + d},${116 + d},${74 + d})`;
          ctx.fillRect(0, y, s, 3);
        }
      }, 256, 1);
      break;
    case 'waterFlow':
    default:
      roughness = 0.14;
      metalness = 0.28;
      map = makeCanvasTexture((ctx, s) => {
        ctx.fillStyle = '#0ea5e9';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 160; i++) {
          ctx.fillStyle = `rgba(224,242,254,${0.14 + Math.random() * 0.28})`;
          ctx.fillRect(Math.random() * s, Math.random() * s, 28 + Math.random() * 34, 4);
        }
      }, 256, 2);
      animatedTexture = map;
      break;
  }

  registry.register(map);
  const material = registry.register(
    new THREE.MeshStandardMaterial({
      map,
      roughness,
      metalness,
    })
  );
  return { material, animatedTexture };
}
