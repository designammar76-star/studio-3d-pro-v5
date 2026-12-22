import type { TemplateCategory, TemplateId } from '../scene/types';

export interface TemplateMeta {
  id: TemplateId;
  category: TemplateCategory;
  label: string;
  defaultColor: string;
  isStreetModule?: boolean;
}

export const TEMPLATE_CATALOG: TemplateMeta[] = [
  // Geometry (4)
  { id: 'cube', category: 'geo', label: 'مكعب', defaultColor: '#e11d48' },
  { id: 'sphere', category: 'geo', label: 'كرة', defaultColor: '#3b82f6' },
  { id: 'cylinder', category: 'geo', label: 'أسطوانة', defaultColor: '#10b981' },
  { id: 'cone', category: 'geo', label: 'مخروط', defaultColor: '#f59e0b' },
  // Streets (5)
  { id: 'road.straight', category: 'street', label: 'شارع مستقيم', defaultColor: '#334155', isStreetModule: true },
  { id: 'road.crossX', category: 'street', label: 'تقاطع X', defaultColor: '#334155', isStreetModule: true },
  { id: 'road.crossT', category: 'street', label: 'تقاطع T', defaultColor: '#334155', isStreetModule: true },
  { id: 'road.crossY', category: 'street', label: 'تقاطع Y', defaultColor: '#334155', isStreetModule: true },
  { id: 'road.curve45', category: 'street', label: 'منحني 45°', defaultColor: '#334155', isStreetModule: true },
  // Urban props (6)
  { id: 'urban.lamp', category: 'urban', label: 'عمود إنارة', defaultColor: '#64748b' },
  { id: 'urban.trafficLight', category: 'urban', label: 'إشارة مرور', defaultColor: '#334155' },
  { id: 'urban.sidewalk', category: 'urban', label: 'رصيف/جزيرة', defaultColor: '#cbd5e1', isStreetModule: true },
  { id: 'urban.coneBarrier', category: 'urban', label: 'قمع مروري', defaultColor: '#f97316' },
  { id: 'urban.tree', category: 'urban', label: 'شجرة مدينة', defaultColor: '#22c55e' },
  { id: 'urban.building', category: 'urban', label: 'مبنى بسيط', defaultColor: '#cbd5e1', isStreetModule: true },
];

export function getTemplateMeta(id: TemplateId): TemplateMeta {
  return TEMPLATE_CATALOG.find((t) => t.id === id) ?? TEMPLATE_CATALOG[0];
}
