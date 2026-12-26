# Tumbler’s fly-through cumulus

[Illustrated field note and print layout](https://catronin.com/labs/clouds/)

I wanted clouds big enough to build a village on, and I wanted to fly through them. Tumbler draws them in WebGL 2 as procedural volumes. Each cloud is an axis-aligned box with a world-space center, three dimensions in meters and a seed. The box bounds the work. A density function inside it makes the shape, from outside or from within.

For a first port, build one cloud with a fixed seed, sun and wind. Add more once the same shader works from below, at the edge, inside and above.

## Build one convincing cloud

### 1. Stack the billows

Work in units of the cell’s mean width, so billows stay round however tall the box is.

- Begin with a broad body whose widest part sits just above the base. Cutting it there leaves the cloud flat underneath.
- Add three unequal stacks of turrets, with 6, 4 and 2 in them. The tallest nearly reaches the top of the cell. The seed varies the height and bearing of the other two.
- Step each turret off its stack’s axis and spread the radii widely, so some dominate and others are knobs.
- Give each turret one smaller lobe on its upper side, leaning outward.
- Take the maximum of all 25 signed profiles.
- Shift the crown downwind by about 0.06 cell widths, and stretch the downwind side into a thinner trail.

Compute the billow positions once from the seed and share them with the view, light and shadow shaders. All three must march the same cloud.

### 2. Erode the edges

Bake one repeating 48 × 48 × 48 RGBA8 texture. Put smooth value noise in red (4, 8 and 16 lattice cells per tile, weighted 0.58, 0.28 and 0.14). Put inverted Worley noise in green (6 cells) and blue (12 cells). Use linear filtering and repeat wrap. Scroll the coordinates with the wind and leave the billows anchored.

```text
shape += gain * (0.82 * (value(q) - 0.5) - 0.30 * (1 - coarse(q)))
shape -= gain * 0.18 * (1 - coarse(0.43 * q))   // larger lobes
shape -= gain * 0.12 * (1 - coarse(1.6 * q))    // smaller lobes
shape -= gain * 0.10 * (1 - fine(2.7 * q)) * fray   // strongest low down and in the trail
shape *= 1.5 * frequency / 1.15                 // stops the soft edge widening as fast as the cloud
density = smoothstep(-0.09, 0.14 - 0.11 * heightInCell, shape) * edgeMasks
```

Here `frequency = 1.15 * clamp(sqrt(width / 750 m), 1, 1.9)` and `gain = sqrt(1.15 / frequency)`. Wider clouds get more billows, each shallower for its size. This is what makes a large cloud read as large. The narrowing ramp gives crowns a harder edge than bases.

### 3. March through it

1. Render the opaque world and keep its depth.
2. Intersect the camera ray with the cell. Clamp the entry to zero for a camera inside, and stop at the opaque world along that ray.
3. Narrow the interval to where the ray crosses a billow’s reach. In a tall cell most of the box is empty.
4. Choose the sample count from the length that is left: at least 10 m between samples and at most 96 of them. Offset them with a stable per-pixel jitter.
5. Accumulate front to back and stop when almost nothing gets through. Fade density over the last 90 m before terrain so a base meets a ridge softly.
6. Composite in linear color before tone mapping. Fade distant clouds toward the clear-sky color in the same direction.

```text
entry, exit = intersect(ray, cell)
entry = max(entry, 0)
exit = min(exit, distanceToOpaqueWorldAlongRay)
entry, exit = narrowToBillows(ray, entry, exit)
if exit <= entry: skip

n = clamp(ceil((exit - entry) / 10 m), 1, 96)
ds = (exit - entry) / n
T = 1
C = 0
for i in 0 .. n - 1:
    p = ray.origin + ray.direction * (entry + (i + pixelJitter) * ds)
    a = 1 - exp(-0.014 * density(p) * ds)
    C += T * a * litCloudColor(p)
    T *= 1 - a
    if T < 0.012: break
outLinear = C + T * opaqueSceneLinear
```

The loop draws one cell. Tumbler blends separate cells as transparent boxes, which only approximates clouds that overlap. If yours overlap often, integrate them in one march.

### 4. Give it light

- **Sunlight.** Take five samples toward the sun, each step 2.2 times longer than the last, starting at 10 m or 1/62 of the cell height, whichever is larger. Leave out the finest noise. Store `exp(-0.028 * depth)` for direct light and `exp(-0.006 * depth)` for light that has scattered through. Use the first plus 0.2 of the second.
- **Relief.** Sample density once more a short way toward the sun, then again 3.5 times farther. The first lets one billow shade its neighbor. The second makes deep creases between plumes.
- **Sky light.** Make the shade cooler and darker toward the base and inside creases, and brighter in thin outer cloud. Warm it when the sun is low.
- **Rim.** Add a small forward-scattering lobe so edges glow when you look toward the sun.

## Make it fast

Keep the slow, complete march as a switch. Every shortcut below was judged against it.

**Cache the sunlight.** It changes slowly, so store both light terms in a 32 × 32 × 32 grid per cloud and refresh it about twice per simulation second, or when the sun or wind changes. Tumbler packs the grid into a padded 2D atlas. A native 3D texture works too. Keep full detail in the view march.

**March a quarter of the pixels.** Tumbler draws clouds at half width and half height, then marches one pixel of every 2 × 2 block each frame and carries the other three forward.

- Shift the projection so each marched pixel uses exactly the ray, depth and jitter it would have had in the full march. A still view then settles to nearly the same picture.
- Store the cloud’s distance, weighted by how much each sample covers. Use it to find where a pixel was last frame.
- Store the distance to the solid that ended each ray. Reuse a pixel, old or new, only if it met the same solid. Tumbler allows 20% plus 2 m.
- While the view moves, hold old colors within the range of their fresh neighbors so edges don’t trail. Don’t do this when the view is still, because it softens detail.
- March every pixel after a teleport.
- Keep camera translation out of the matrices. With a near plane at 0.15 m and a far plane at 60 km, 32-bit floats lose enough precision to make carried pixels drift. Use the view rotation and add the eye’s movement separately.

On a fanless M2 MacBook Air at 1440 × 900, four test flights around the largest clouds went from 22–26 to 30–33 frames per second.

**Draw distant clouds with fewer samples and the same light.** Beyond 6.5 km Tumbler uses at most 40 samples and no cache, and computes the sunlight directly.

## Build a sky

- **Follow the air.** Sun-facing slopes start thermals, rising air meets over ridges, and wind carries clouds downwind of their source. Snow reflects sunlight and starts fewer.
- **Use a long tail of sizes.** Many small clouds, a few very large ones. The small ones give the large ones scale.
- **Give each time of day its own sky.** Tumbler has small rows along the crests in the morning, towers in the late afternoon and a broken deck at twilight.
- **Match the clouds to the game.** The cloud base sits at the top of the thermals, so a good climb takes you to the clouds.
- **Then compose.** Move the important clouds by hand for the places players stop to look.
- **Shade the ground.** March the same density from the terrain toward the sun into a 256 × 256 map, and dim only direct sunlight with it. Make sure overlapping shadows multiply. Tumbler still has a bug here: clearing each cloud’s rectangle before drawing it can erase the shadow underneath.

## Lessons

1. **A big cloud isn’t a small cloud scaled up.** Size comes from more, shallower billows and an edge that widens slower than the cloud.
2. **Vary the sizes before you sharpen the detail.** Sharpening the finest noise turned every cloud into a heap of identical balls.
3. **Put clouds where the air would make them,** then move the important ones by hand.
4. **Cheaper is fine. Different isn’t.** Guessing sunlight from height left distant clouds pale and flat. Fewer samples of the real light fixed it for about 0.7 ms at worst.
5. **Spend effort by distance.** Spacing samples at least 10 m apart gave the thin twilight deck 5 to 22% more frames with no visible change.
6. **“Nothing here” and “I couldn’t see” are different answers.** A ray blocked by a wing records no cloud, just like clear sky. Reusing those pixels painted strips of sky around everything in front of the clouds.
7. **Test what the player sees.** The test flights had hidden the wing, so they missed that bug.
8. **Ask what else ignores depth.** Glass, smoke and glowing effects often write none, so clouds behind them get painted on top. Draw them in their own layer after the clouds, and use the stored cloud distance to let nearer clouds cover them.

## Review in motion

Record the same camera path below, grazing the edge, inside and above. Pass a ridge, a tree and the player’s own character in front of the clouds. Try a low, warm sun and a high one. Compare with the full march, both still and moving. Look for stepping, strips of sky around nearby objects, trailing edges, seams in the noise and sudden changes when the light refreshes. Report median and 95th-percentile frame times.

For a coding agent, provide this guide, a reference capture, your renderer’s depth and color conventions, and one fixed camera route. Ask for the first fly-through, its timings and a comparison with a higher-sample render before adding the rest of the sky.

The broad approach of eroding a simple shape with noise comes from Guerrilla’s Nubis work. See the [Nubis authoring talk](https://www.guerrilla-games.com/read/nubis-authoring-real-time-volumetric-cloudscapes-with-the-decima-engine) and [Nubis³](https://www.guerrilla-games.com/read/nubis-cubed).
