import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from 'three';

export const DUSK_HAZE = '#ad623d';
export const SUNSET_DIRECTION = new Vector3(-0.23, 0.092, 1).normalize();

export function createSunsetSky() {
  const sky = new Mesh(new SphereGeometry(1, 40, 24), new ShaderMaterial({
    side: BackSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      haze: { value: new Color(DUSK_HAZE) },
      horizon: { value: new Color('#d99054') },
      zenith: { value: new Color('#563e4b') },
      amber: { value: new Color('#9b4b34') },
      sunlight: { value: new Color('#e9a45d') },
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
      uniform vec3 horizon;
      uniform vec3 zenith;
      uniform vec3 amber;
      uniform vec3 sunlight;
      uniform vec3 sunDirection;

      float cloudRibbon(float angle, float height, float center, float phase) {
        float curve = center + 0.015 * sin(angle * 4.0 + phase);
        curve += 0.006 * sin(angle * 11.0 - phase);
        float body = 1.0 - smoothstep(0.005, 0.034, abs(height - curve));
        float ends = 0.6 * sin(angle * 3.0 + phase) + 0.4 * cos(angle * 9.0 - phase);
        return body * smoothstep(-0.05, 0.7, ends);
      }

      void main() {
        vec3 direction = normalize(skyDirection);
        float height = direction.y;
        float angle = atan(direction.x, direction.z);
        vec3 color = mix(haze, horizon, smoothstep(-0.38, 0.025, height));
        color = mix(color, amber, smoothstep(0.015, 0.28, height));
        color = mix(color, zenith, smoothstep(0.17, 0.85, height));

        float facing = max(0.0, dot(direction, sunDirection));
        color = mix(color, sunlight, pow(facing, 18.0) * 0.48);
        color = mix(color, vec3(0.81, 0.39, 0.16), pow(facing, 104.0) * 0.31);
        float disk = smoothstep(0.99928, 0.99953, facing);
        color = mix(color, vec3(0.93, 0.69, 0.43), disk);

        float clouds = 0.48 * cloudRibbon(angle, height, -0.073, 3.1);
        clouds += cloudRibbon(angle, height, 0.037, 2.7);
        clouds += 0.78 * cloudRibbon(angle, height, 0.121, 5.2);
        clouds += 0.57 * cloudRibbon(angle, height, 0.224, 1.6);
        color = mix(color, mix(amber, sunlight, facing * facing * 0.45), min(clouds * 0.53, 0.66));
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
