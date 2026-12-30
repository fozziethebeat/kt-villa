/**
 * Draws the snow from small data textures (one texel per cell):
 *   uSnowA = depth / 2, roughness, corduroy quality
 *   uSnowB = cos a, sin a (tiller heading), metres across the tiller / 8 + 0.5
 *   uSnowC = ice, setting progress
 *   uSnowD = piste mask, steepness
 * Units are metres, y down the slope.
 */
export const SNOW_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 outTexCoord;
uniform sampler2D uSnowA;
uniform sampler2D uSnowB;
uniform sampler2D uSnowC;
uniform sampler2D uSnowD;
uniform vec2 uSize;
uniform vec3 uRig;      // x, y, heading
uniform float uDawn;    // 0 night .. 1 sunrise
uniform float uFog;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float depthAt(vec2 p) { return texture2D(uSnowA, vec2(p.x / uSize.x, 1.0 - p.y / uSize.y)).r * 2.0; }
float lumps(vec2 p) { return noise(p * 2.3) * 0.7 + noise(p * 6.1) * 0.3; }

// Warm cone from a lamp at o pointing along dir.
float cone(vec2 p, vec2 o, vec2 dir, float reach, float tight) {
  vec2 d = p - o;
  float len = length(d);
  float aim = dot(d / max(len, 0.01), dir);
  return smoothstep(tight, 1.0, aim) * smoothstep(reach, 0.0, len) * smoothstep(0.0, 1.5, len);
}

void main() {
  vec2 uv = outTexCoord;
  vec2 p = vec2(uv.x, 1.0 - uv.y) * uSize;
  vec3 s = texture2D(uSnowA, uv).rgb;
  vec3 b = texture2D(uSnowB, uv).rgb;
  vec2 c = texture2D(uSnowC, uv).rg;
  vec2 d = texture2D(uSnowD, uv).rg;
  float depth = s.r * 2.0;
  float ice = smoothstep(0.15, 0.7, c.r);
  float rough = s.g * (1.0 - 0.7 * ice);
  float cord = smoothstep(0.35, 0.8, s.b);

  // Surface slope: snow depth + lumps + corduroy ribs.
  float e = 0.3;
  vec2 g = vec2(depthAt(p + vec2(e, 0.0)) - depthAt(p - vec2(e, 0.0)), depthAt(p + vec2(0.0, e)) - depthAt(p - vec2(0.0, e))) / (2.0 * e) * 2.6; // exaggerated so moguls read
  float n0 = lumps(p);
  g += vec2(lumps(p + vec2(0.1, 0.0)) - n0, lumps(p + vec2(0.0, 0.1)) - n0) * 10.0 * rough * 0.15 * (1.0 - cord);
  float a = atan(b.g * 2.0 - 1.0, b.r * 2.0 - 1.0);
  vec2 across = vec2(-sin(a), cos(a));
  g += across * cos((b.b - 0.5) * 8.0 * 6.2832 / 0.5) * mix(0.42, 0.26, uDawn) * cord;
  vec3 n = normalize(vec3(-g, 1.0));

  vec3 sky = mix(vec3(0.13, 0.17, 0.27), vec3(0.50, 0.47, 0.60), uDawn);
  vec3 key = mix(vec3(0.34, 0.40, 0.54), vec3(0.74, 0.50, 0.36), uDawn);
  vec3 keyDir = normalize(mix(vec3(-0.6, -0.45, 0.6), vec3(0.75, -0.35, 0.5), uDawn));
  vec3 albedo = mix(vec3(0.80, 0.85, 0.94), vec3(1.0), cord);
  albedo *= mix(0.80, 1.0, d.r);
  // Unset corduroy is damp and dull; it brightens as it sets.
  albedo = mix(albedo, albedo * mix(vec3(0.66, 0.82, 0.86), vec3(1.0), smoothstep(0.75, 1.0, c.g)), cord);
  albedo = mix(albedo, vec3(0.42, 0.68, 0.86), ice * 0.75);
  // Steep ground is darker, with faint contour lines.
  albedo *= 1.0 - d.g * (0.13 + 0.12 * smoothstep(0.86, 1.0, sin(p.y * 2.1)));
  albedo *= 1.0 - rough * 0.16 * (1.0 - cord);
  float bare = 1.0 - smoothstep(0.08, 0.2, depth + (n0 - 0.5) * 0.08);
  albedo = mix(albedo, vec3(0.40, 0.31, 0.24), bare);
  vec3 col = albedo * (sky + key * max(0.0, dot(n, keyDir)));

  // Lamps sit low, so they rake across the ribs.
  vec2 dir = vec2(cos(uRig.z), sin(uRig.z));
  vec2 front = uRig.xy + dir * 2.0;
  vec2 back = uRig.xy - dir * 1.6;
  float beam = cone(p, front, dir, 24.0, 0.80);
  float work = cone(p, back, -dir, 15.0, 0.62);
  float spill = smoothstep(7.0, 0.0, length(p - uRig.xy)) * 0.35;
  vec3 toFront = normalize(vec3(front - p, 2.4));
  vec3 toBack = normalize(vec3(back - p + across * 5.0, 3.0));
  float lamps = 1.0 - 0.75 * uDawn;
  col += albedo * vec3(1.0, 0.74, 0.42) * beam * 0.80 * (0.35 + max(0.0, dot(n, toFront))) * lamps;
  col += albedo * vec3(1.0, 0.80, 0.54) * (work * 0.55 + spill) * (0.35 + max(0.0, dot(n, toBack))) * lamps;
  col += vec3(0.5, 0.7, 0.9) * ice * pow(max(0.0, n.z), 40.0) * (0.10 + 0.5 * (beam + work) * lamps);
  float haze = uFog * smoothstep(6.0, 21.0, length(p - uRig.xy));
  col = mix(col, mix(vec3(0.20, 0.24, 0.33), vec3(0.72, 0.66, 0.72), uDawn), haze * 0.93);
  gl_FragColor = vec4(min(col, 1.0), 1.0);
}
`;
