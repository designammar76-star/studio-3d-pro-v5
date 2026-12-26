import { ShaderMaterial } from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  normalizeColorGradeSettings,
  type ColorGradeSettings,
} from '../../domain/lighting/presets';

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  uniform sampler2D tDiffuse;
  uniform float uBrightness;
  uniform float uContrast;
  uniform float uSaturation;
  uniform float uTemperature;
  uniform float uTint;
  uniform float uHueRotate;
  uniform float uSepia;
  varying vec2 vUv;

  vec3 rotateHueYiq(vec3 rgb, float angle) {
    float y = dot(rgb, vec3(0.299, 0.587, 0.114));
    float i = dot(rgb, vec3(0.596, -0.274, -0.322));
    float q = dot(rgb, vec3(0.211, -0.523, 0.312));
    float c = cos(angle);
    float s = sin(angle);
    float rotatedI = i * c - q * s;
    float rotatedQ = i * s + q * c;
    return vec3(
      y + 0.956 * rotatedI + 0.621 * rotatedQ,
      y - 0.272 * rotatedI - 0.647 * rotatedQ,
      y - 1.106 * rotatedI + 1.703 * rotatedQ
    );
  }

  void main() {
    vec4 source = texture2D(tDiffuse, vUv);
    vec3 color = max(source.rgb, vec3(0.0));

    // Linear-light exposure is applied by OutputPass through renderer.toneMappingExposure.
    color *= uBrightness;

    // Approximate RGB white-balance gains in the linear working space.
    float temperature = clamp(uTemperature, -1.0, 1.0);
    float tint = clamp(uTint, -1.0, 1.0);
    color *= vec3(
      1.0 + temperature * 0.10 + tint * 0.035,
      1.0 - tint * 0.08,
      1.0 - temperature * 0.10 + tint * 0.035
    );

    // Keep contrast centered around an 18% linear-light middle grey.
    color = (color - vec3(0.18)) * uContrast + vec3(0.18);

    float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(luminance), color, uSaturation);

    if (abs(uHueRotate) > 0.0001) {
      color = rotateHueYiq(color, radians(uHueRotate));
    }

    vec3 sepiaColor = vec3(
      dot(color, vec3(0.393, 0.769, 0.189)),
      dot(color, vec3(0.349, 0.686, 0.168)),
      dot(color, vec3(0.272, 0.534, 0.131))
    );
    color = mix(color, sepiaColor, uSepia);

    gl_FragColor = vec4(max(color, vec3(0.0)), source.a);
  }
`;

export class ColorGradePass extends ShaderPass {
  constructor() {
    const material = new ShaderMaterial({
      name: 'Studio3DColorGrade',
      uniforms: {
        tDiffuse: { value: null },
        uBrightness: { value: 1 },
        uContrast: { value: 1 },
        uSaturation: { value: 1 },
        uTemperature: { value: 0 },
        uTint: { value: 0 },
        uHueRotate: { value: 0 },
        uSepia: { value: 0 },
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      toneMapped: false,
      depthTest: false,
      depthWrite: false,
    });
    super(material);
  }

  setSettings(settings: ColorGradeSettings): void {
    const normalized = normalizeColorGradeSettings(settings);
    this.uniforms.uBrightness.value = normalized.brightness;
    this.uniforms.uContrast.value = normalized.contrast;
    this.uniforms.uSaturation.value = normalized.saturation;
    this.uniforms.uTemperature.value = normalized.temperature;
    this.uniforms.uTint.value = normalized.tint;
    this.uniforms.uHueRotate.value = normalized.hueRotate;
    this.uniforms.uSepia.value = normalized.sepia;
  }
}
