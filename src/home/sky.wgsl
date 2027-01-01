// Night sky behind the brain: a fixed star field, and a little of its light.
import { hash2 } from "@vgpu/wgsl-std/hash";

struct Sky {
  time: f32,
  progress: f32, // lerped page scroll, 0..1
  aspect: f32,
  center: vec2f, // the brain's position, uv space
  pointer: vec2f, // -0.5..0.5
}
@group(0) @binding(0) var<uniform> sky: Sky;

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let scale = vec2f(sky.aspect, 1.0);
  let p = (uv - sky.center) * scale - sky.pointer * 0.04;

  let core = 0.004 / (dot(p, p) + 0.004) * (1.0 - sky.progress * 0.7);

  let cell = floor(uv * scale * 160.0);
  let h = hash2(cell);
  let star = step(0.993, h.x) * (0.45 + 0.55 * sin(sky.time * 1.3 + h.y * 40.0));

  let night = vec3f(0.043, 0.047, 0.071);
  let rose = vec3f(0.96, 0.4, 0.62);
  let color = night + rose * (core * 0.16) + vec3f(star * 0.3);
  return vec4f(color, 1.0);
}
