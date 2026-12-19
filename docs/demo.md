# A 45-second silent demo

Time | On screen | Caption
---|---|---
0–5 s | Hold on the square spot and separate flower target. | Flat glass · 32.48% in the flower
5–11 s | Choose Shape the glass. Leave the final step visible. | Shaped glass · 96.67% in the flower
11–17 s | Scrub backward, switch to Mesh, then advance to the end. | Each stop is a saved surface
17–23 s | Return to Rays. Inspect a patch and drag across the plate. | Follow the cyan hits
23–30 s | Move the wall from 100 to 140 mm and back. | Same glass, different wall
30–39 s | Clear the target, draw a V and run Shape the glass. | A fresh CPU solve
39–45 s | Pause on the result, then reset. | Simulation · one wavelength · no physical test

## Three reproducible cases

1. **Normal.** Reload, select Bloom, then Shape the glass. At step 121, 100 mm, 0°, expect 96.67% in the target and 100.00% on the screen. Run `node qa/recount.mjs` to check the first number.
2. **Edge.** Keep the final Bloom surface, press End on the wall slider to reach 140 mm. The petals distort. Use the 90° control four times, then return to 100 mm. The original projection returns. The ±10% numerical comparison is in [results](results.md).
3. **Failure.** Clear the drawing. The solver disables the action because a blank mask has zero energy. Draw again to recover. For a physical failure case, run `node --test --test-name-pattern="steep plane" tests/optics.test.mjs`. All 1,024 rays in the unit-slope case encounter total internal reflection.

## Build log

- Checked access to the empty project and fixed the model in millimetres. Tested a small CPU design and its derivatives before producing three families of runs.
- Wrote the isolated mesh verifier and scored the saved linear images. Tested a flat counterfactual, changed strokes and perturbed the design.
- Built the bilingual bench and checked Chrome at 1440 × 900 and 390 × 844. The first mobile view crowded the rays against the plate. I reduced the illustrative sample and shortened labels, then reran the interaction checks. The numerical sample stayed fixed.
- Tested keyboard controls, drawing and touch input, cancellation, restart, ray inspection, both alternate views, rotation, wall movement, language retention and reset. The [method note](method.md) lists the limits of those checks.

## Public check · 19 December 2026

[GitHub Pages deployment](https://github.com/loaff123/light-sculpt/actions/runs/50472173380) served the static tree from [the source build](https://github.com/loaff123/light-sculpt/commit/b2ebd48071af8dcd093e0d6eb39a83b0bd4712cf). The [desktop](desktop.png) and [mobile](mobile.png) captures show the deployed site after the final Bloom step. I used signed-out Chrome 159.0.8154.108 with a desktop viewport and an emulated touch viewport. Both runs loaded the project subpath, solved a new drawing, switched languages without losing state, reset to the original screen and followed the repository and demo links. No asset or browser errors were reported.

The first 16 hex digits of the screen canvas PNG data URL's SHA-256 are useful for comparing these runs. This hashes the computed light separately from the labelled diagram. Browser versions and rasterisation can change these values.

Viewport | Flat | Intermediate | Shaped | Wall 140 mm | Custom
---|---|---|---|---|---
1440 × 900 | 23d5e95003b11b3c | c88ad4eabfde8d42 | 0b20df8117946752 | c077fb762dd9824a | ba263068907e55d7
390 × 844 | 23d5e95003b11b3c | c88ad4eabfde8d42 | 0b20df8117946752 | c077fb762dd9824a | 31be68ff7454e878

The desktop sketch was a V. The mobile sketch used three taps. The two custom projections should differ. I also compared all 12 served assets against the deployed Git tree and checked the exported Bloom mesh against the archived verifier input. All 66,049 heights and scene parameters matched. Rebuilding from a clean archive reproduced the three preset files and all 34 linear irradiance arrays exactly on the same machine.

## CV bullet

- Built a browser-based differentiable optics solver and independently verified a simulated glass surface with 1,048,576 rays, increasing incident light inside a flower target from 32.48% to 96.91%.

## 中文演示提纲

前 11 秒展示平板光斑和优化后的花朵。接下来 12 秒拖动步数、查看网格并追踪局部光线。第 23 至 30 秒将墙移到 140 mm 再移回。随后手绘 V 字并现场求解，最后重置。全程保留模拟标识。

正常情况检查花朵在 100 mm 时的 96.67%。边界情况把墙移到最远再恢复。失败情况清空画板，确认空白图案无法求解，画一笔后恢复。单位斜率的极端平面测试中，1,024 条光线全部发生全反射。
