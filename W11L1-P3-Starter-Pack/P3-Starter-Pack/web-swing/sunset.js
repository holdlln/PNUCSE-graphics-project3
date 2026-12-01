import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

// The fog and the far horizon share this tint so distant towers melt into the sky.
export const DUSK_HAZE = '#c47862';
export const SUNSET_DIRECTION = new Vector3(-0.23, 0.092, 1).normalize();

export function createSunsetSky() {
  const sky = new Mesh(new SphereGeometry(1, 48, 32), new ShaderMaterial({
    side: BackSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      haze: { value: new Color(DUSK_HAZE) },
      horizonWarm: { value: new Color('#ffb466') },
      horizonCool: { value: new Color('#d88378') },
      rose: { value: new Color('#c4506e') },
      violet: { value: new Color('#5a3473') },
      zenith: { value: new Color('#1d1c48') },
      sunlight: { value: new Color('#ffd08a') },
      sunDirection: { value: SUNSET_DIRECTION },
    },
    vertexShader: /* glsl */`
      varying vec3 skyDirection;
      void main() {
        skyDirection = position;
        // Rotate with the view while staying infinitely far from the camera.
        vec4 clip = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 skyDirection;
      uniform vec3 haze;
      uniform vec3 horizonWarm;
      uniform vec3 horizonCool;
      uniform vec3 rose;
      uniform vec3 violet;
      uniform vec3 zenith;
      uniform vec3 sunlight;
      uniform vec3 sunDirection;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float total = 0.0, amplitude = 0.5;
        for (int i = 0; i < 4; i++) {
          total += amplitude * noise(p);
          p *= 2.03;
          amplitude *= 0.5;
        }
        return total;
      }

      // Long stratus bands that thin out toward their ends.
      float cloudBand(float angle, float height, float center, float thickness, float phase) {
        float wobble = 0.018 * sin(angle * 3.0 + phase) + 0.008 * sin(angle * 9.0 - phase);
        float body = 1.0 - smoothstep(0.0, thickness, abs(height - center - wobble));
        float breakup = fbm(vec2(angle * 5.5 + phase, height * 22.0 + phase));
        return body * smoothstep(0.38, 0.72, breakup);
      }

      void main() {
        vec3 direction = normalize(skyDirection);
        float height = direction.y;
        float angle = atan(direction.x, direction.z);
        float facing = max(0.0, dot(direction, sunDirection));
        float sunSide = smoothstep(-0.2, 1.0, dot(normalize(direction.xz + 1e-5), normalize(sunDirection.xz)));

        vec3 horizon = mix(horizonCool, horizonWarm, sunSide);
        vec3 color = mix(haze, horizon, smoothstep(-0.3, 0.0, height));
        color = mix(color, rose, smoothstep(0.03, 0.22, height) * (0.55 + 0.45 * sunSide));
        color = mix(color, violet, smoothstep(0.12, 0.45, height));
        color = mix(color, zenith, smoothstep(0.35, 0.95, height));

        // Wide warm bloom, a tighter halo and the disk itself.
        color += sunlight * pow(facing, 6.0) * 0.22;
        color = mix(color, sunlight, pow(facing, 40.0) * 0.6);
        color = mix(color, vec3(1.0, 0.84, 0.58), smoothstep(0.9993, 0.99965, facing));

        float clouds = 0.9 * cloudBand(angle, height, 0.028, 0.03, 1.3);
        clouds += cloudBand(angle, height, 0.085, 0.024, 4.1);
        clouds += 0.8 * cloudBand(angle, height, 0.16, 0.04, 2.2);
        clouds += 0.55 * cloudBand(angle, height, 0.27, 0.05, 5.7);
        clouds = min(clouds, 1.0);
        // Undersides catch the sun: gold near it, rose and lilac further around the sky.
        vec3 lit = mix(vec3(0.55, 0.32, 0.52), vec3(1.0, 0.55, 0.42), sunSide);
        lit = mix(lit, vec3(1.0, 0.82, 0.55), pow(facing, 8.0));
        vec3 shade = mix(violet, rose, 0.35) * 0.75;
        vec3 cloudColor = mix(shade, lit, smoothstep(0.0, 0.3, height) * 0.4 + 0.6 * sunSide);
        color = mix(color, cloudColor, clouds * 0.78);

        // A few early stars opposite the sun.
        vec2 starCell = floor(vec2(angle * 120.0, height * 140.0));
        float star = step(0.9965, hash(starCell)) * smoothstep(0.35, 0.8, height) * (1.0 - sunSide);
        color += vec3(0.9, 0.88, 1.0) * star * 0.6 * (1.0 - clouds);

        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }
    `,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  sky.name = 'sunset-sky';
  return sky;
}
