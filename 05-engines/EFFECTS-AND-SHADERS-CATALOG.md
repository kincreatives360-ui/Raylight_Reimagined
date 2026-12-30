# Complete Effects & Procedural Shaders Parameter Catalog

All parameters below were empirically extracted from the live Raylight editor (`[OBSERVED]`).

---

## 1. Post-Processing Adjustment Layer Pipeline (34 Effects)

**Pipeline Auto-Sort Behavior `[OBSERVED]`:** When an effect is added to an `Effects` adjustment layer, Raylight automatically inserts it into its canonical render-pass order (e.g., `Motion blur` inserts between `Bloom` and `Vignette`; `Transform` and `Grayscale` insert before `Edge fade`). Every effect row exposes: Settings popover, Effect switcher combobox, Visibility eye toggle, Remove button, and in Node View (`@xyflow/react`) a `Where: Everywhere` mask/source socket.

### Complete 34-Effect Parameter Schema `[OBSERVED]`

| # | Effect | Exact Parameters, Control Types, Defaults & Animatable Flags |
|---|---|---|
| 1 | **Color grade** | `Exposure` (slider), `Saturation` (slider), `Look` (combobox: `None`), `Wheels, curves, keys and scopes` (button -> opens Video Grade), `Mix` (`100 %`, anim), `Color grade mask` |
| 2 | **Depth of field** | `Focus on` (combobox: `A point`), `Aperture` (`f/ 0.7`, anim) + `Blur settings`, `Bokeh` (combobox: `Spherical`), `Position X` (`-1.9`, anim), `Position Y` (`0.7`, anim), `Depth D` (`1.81`, anim) + `Snap to <Layer>` button, `Mix` (`100 %`, anim), `Depth of field mask` |
| 3 | **Bloom** | `Style` (`Classic` \| `Deep`), `Intensity` (`1`, anim), `Threshold` (`85 %`, anim), `Mix` (`100 %`, anim), `Bloom mask` |
| 4 | **Vignette** | `Intensity` (`83 %`, anim), `Mix` (`100 %`, anim), `Vignette mask` |
| 5 | **Color split** | `Mode` (`Lens` \| `Split`), `Amount` (`13.5`, anim) + `Fringe settings`, `Softness` (`0 %`, anim), `Mix` (`100 %`, anim), `Color split mask` |
| 6 | **Edge fade** | `Color` (picker + hex `000102` + `Use background color`), `Insets` (4 scrubs: Top/Right/Bottom/Left, e.g. `0, 0, 0, 78`), `Mix` (`100 %`, anim), `Edge fade mask` |
| 7 | **Motion blur** | `Shutter` (`180 °`, anim), `Samples` (`16`), `Mix` (`100 %`, anim), `Motion blur mask` |
| 8 | **Glow** | `Threshold` (`60 %`, anim) + `Glow settings`, `Radius` (`40 px`, anim), `Intensity` (`1 ×`, anim) |
| 9 | **Blur** | `Radius` (`12 px`, anim) + `Blur settings`, `Amount` (`Amount source`: `None`) |
| 10 | **Film grain** | `Stock` (combobox: `Tungsten 500`) + `Grain settings`, `Amount` (`35 %`, anim), `Size` (`1.75`), `Mix` (`100 %`, anim), `Film grain mask` |
| 11 | **Lens distortion** | `Mode` (`Pinch` \| `Barrel`), `Strength` (`90 °`, anim) + `Lens settings`, `Mix` (`100 %`, anim), `Lens distortion mask` |
| 12 | **Stop motion** | `Rate` (combobox: `On 3s (10 fps)`) |
| 13 | **Atmosphere** | `Amount` (`100 %`, anim), `Fog` (`50 %`, anim), `Mist` (`20 %`, anim), `Haze` (`25 %`, anim), `Color` (picker + `000102` + `Use background color`), `Depth Show` button, `Mix` (`100 %`, anim), `Atmosphere mask` |
| 14 | **Glitch** | `Intensity` (`50 %`, anim), `Speed` (`1`, anim `Animate glitch speed`), `Mix` (`100 %`, anim), `Glitch mask` |
| 15 | **Ghost** | `Opacity` (`8 %`, anim), `Offset` (`6`, anim), `Blur` (`3`, anim), `Mix` (`100 %`, anim), `Ghost mask` |
| 16 | **Fisheye** | `Distortion` (`45 %`, anim), `Mix` (`100 %`, anim), `Fisheye mask` |
| 17 | **Gradient map** | `Presets` (`Sunwash` \| `Cyanotype` \| `Infrared` \| `Ember` \| `Moss`), `Blend` (`100 %`, anim), `Flip gradient`, `Gradient stops` (8-stop editor `0%..100%` + `Add stop` + per-stop pos/color/opacity/remove), `Shift` (`0 %`, anim), `Spread` (`100 %`, anim), `Mix` (`100 %`, anim), `Gradient map mask` |
| 18 | **Displace** | `Amount` (`40 px`, anim) + `Displace settings`, `Direction` (`0 °`, anim), `Map` (`Map source`: `Noise` + `Map map settings`) |
| 19 | **Glass** | `Bend` (`30 px`, anim) + `Glass settings`, `Softness` (`6 px`, anim), `Shine` (`0.35 ×`, anim), `Surface` (`Surface source`: `Noise` + `Surface map settings`) |
| 20 | **Transform** | `X` (`0 px`, anim) + `Transform settings`, `Y` (`0 px`, anim), `Scale` (`1 ×`, anim), `Rotation` (`0 °`, anim) |
| 21 | **Streak blur** | `Length` (`24 px`, anim) + `Streak blur settings`, `Direction` (`0 °`, anim), `Flow` (`Flow source`: `None`) |
| 22 | **Levels** | `Black point` (`0 %`, anim) + `Levels settings`, `White point` (`100 %`, anim), `Midtones` (`1 ×`, anim) |
| 23 | **Tint** | `Darks` (color `000000`, anim) + `Tint settings`, `Lights` (color `7CC4FF`, anim), `Amount` (`100 %`, anim) |
| 24 | **Fill** | `Color` (color `FFFFFF`, anim) + `Fill settings`, `Amount` (`100 %`, anim) |
| 25 | **Brightness** | `Amount` (`125 %`, anim) + `Brightness settings` |
| 26 | **Contrast** | `Amount` (`125 %`, anim) + `Contrast settings` |
| 27 | **Grayscale** | `Amount` (`100 %`, anim) + `Grayscale settings` |
| 28 | **Hue rotate** | `Angle` (`90 °`, anim) + `Hue rotate settings` |
| 29 | **Invert** | `Amount` (`100 %`, anim) + `Invert settings` |
| 30 | **Saturate** | `Amount` (`200 %`, anim) + `Saturate settings` |
| 31 | **Sepia** | `Amount` (`100 %`, anim) + `Sepia settings` |
| 32 | **Channels** | `Red` (combobox) + `Channels settings`, `Green` (combobox), `Blue` (combobox), `Alpha` (combobox) |
| 33 | **RGB split** | `Distance` (`6 px`, anim) + `RGB split settings`, `Direction` (`0 °`, anim), `Amount` (`Amount source`: `None`) |
| 34 | **Gradient wipe** | `Completion` (`0 %`, anim) + `Gradient wipe settings`, `Softness` (`10 %`, anim), `Bright first` (switch), `Order` (`Order source`: `Gradient` + `Order map settings`) |

---

## 2. Per-Layer Effects (`sidebar.effects.add`) `[OBSERVED]`

Separate from adjustment-layer post-FX, individual layers (e.g., `Rectangle`, `Image`, `Text`, `Group`) support **14 per-layer effects**:
- **Observed Active:** **`Liquid glass`** (`Frost: 27`, `Refract: 50 %`, `Disperse: 40 %`, `Shine: 100 %`)
- **Add Picker (13 entries):** `Shadow`, `Glow`, `Bloom`, `Backdrop blur`, `Backdrop filters`, `Layer blur`, `Warp`, `Fabric`, `Screen`, `Agent glow`, `Filters`, `Spectrum`, `Trails`.
- **Effect Styles (`sidebar.effects.styles`):** Reusable preset dialog (`Create effect style`, `Search styles…`, `Suggestions`).

---

## 3. All 18 Procedural Background Shaders (`Comp -> Background -> Shader`) `[OBSERVED]`

Every shader renders in real time on a fullscreen WebGL quad behind the 3D scene and shares a `Speed (1 x)` time-multiplier uniform:

| # | Shader | Color / Palette / Look Presets | Uniform Scrub Controls & Defaults |
|---|---|---|---|
| 1 | **Silk** | `Color` `#000102`, `Accent` `#2E6BE6` | `Speed 1x`, `Waves 100%`, `Focus 100%`, `Glow 100%`, `Shine 100%` |
| 2 | **Undertones** | `Color` `#050506`, `Accent` `#4A7DFF` | `Speed 1x`, `Slats 100%`, `Frost 100%`, `Glow 100%`, `Fringe 100%`, `Angle 28°` |
| 3 | **Mosaic** | `Color` `#E9EDF9`, `Accent` `#E8502A` | `Speed 1x`, `Tiles 100%`, `Frost 100%`, `Glow 100%`, `Rim 100%` |
| 4 | **Mesh Gradient** | `Palette` (5 swatches) | `Speed 1x`, `Swirl 100%`, `Warp 100%`, `Glow 100%`, `Grain 100%` |
| 5 | **Warp** | `Palette` (4 swatches + `Add palette color`) | `Speed 1x`, `Swirl 100%`, `Distort 100%`, `Glow 100%`, `Blend 100%` |
| 6 | **Grain Gradient** | `Color` `#08080E`, `Palette` (4 swatches + Add) | `Speed 1x`, `Scale 100%`, `Blend 100%`, `Bleed 100%`, `Grain 100%` |
| 7 | **Prism** | `Color` `#040406`, `Palette` (5 swatches) | `Speed 1x`, `Rays 100%`, `Spread 100%`, `Glow 100%`, `Angle 28°` |
| 8 | **Halo** | `Color` `#F7F4FB`, `Palette` (5 swatches) | `Speed 1x`, `Size 100%`, `Soft 100%`, `Glow 100%`, `Grain 100%` |
| 9 | **Shift** | `Palette` (5 swatches) | `Speed 1x`, `Blocks 100%`, `Offset 100%`, `Glow 100%`, `Soft 100%` |
| 10 | **Line Screen** | `Color` `#F5B82E`, `Accent` `#E8336B` | `Speed 1x`, `Scale 100%`, `Lines 100%`, `Sheen 100%`, `Angle 28°` |
| 11 | **Dot Matrix** | `Color` `#0B1F24`, `Accent` `#6EE7D8` | `Speed 1x`, `Grid 100%`, `Dots 100%`, `Beams 100%`, `Angle 28°` |
| 12 | **Watercolor** | `Color` `#F4EFE6`, `Palette` (4 swatches + Add) | `Speed 1x`, `Scale 100%`, `Bleed 100%`, `Pigment 100%`, `Paper 100%` |
| 13 | **Voxels** | `Color` `#0A0A0B`, `Accent` `#ECEAE3` | `Speed 1x`, `Rows 100%`, `Scale 100%`, `Shading 100%` |
| 14 | **Acrylic** | `Look`: `Ember`, `Coral`, `Rust`, `Opal`, `Umber`; `Palette` (5 swatches) | `Speed 1x`, `Scale 25%`, `Flow 100%`, `Layout 100%`, `Grain 100%` |
| 15 | **Geode** | `Palette` (4 swatches + Add) | `Speed 1x`, `Facets 100%`, `Blur 100%`, `Light 100%`, `Veins 100%` |
| 16 | **Stipple** | `Look`: `Blush`, `Moss`, `Citrus`; `Color` `#FCCBC0`, `Accent` `#C89BD0` | `Speed 1x`, `Scale 100%`, `Contrast 100%`, `Balance 100%`, `Grain 100%`, `Angle 0°` |
| 17 | **Veil** | `Look`: `Dusk`, `Ember`, `Jade`, `Silver`; `Color` `#050601`, `Palette` (5) | `Speed 1x`, `Scale 100%`, `Flow 100%`, `Glow 100%`, `Grain 0%`, `Angle 0°` |
| 18 | **Flow Light** | `Look`: `Violet`, `Dusk`, `Lagoon`, `Meadow`, `Blush`, `Sky`, `Ember`, `Glade`, `Orchid`, `Dawn`; `Palette` (5) | `Speed 1x`, `Scale 100%`, `Flow 100%`, `Layout 100%`, `Grain 100%`, `Angle 28°` |
