# Independent mesh verifier · 独立网格验证

A flat 20 × 20 mm square under unit illumination gives 1/400 incident flux per mm² on its footprint. The first test checks that number for every bin using 1 mm pixels aligned to 0.1 mm sampling strata. Other tests cover the exit and screen coordinates of tilted planes, both triangle normals, total internal reflection, side escape, screen clipping and invalid geometry.

```sh
node --test verify/trace.test.mjs
node verify/trace.mjs scene.json linear.json
```

For a standalone check, copy just `trace.mjs` and the input JSON into an empty directory. Run `node trace.mjs scene.json linear.json` there. The tracer has no third-party dependencies, receives no target or fitted coefficients and rejects unknown scene fields. It writes the linear image before any scoring. This separation checks data flow and is not a security sandbox.

## Small runnable scene

Save this two-triangle plane as `scene.json`.

```json
{
  "units": "mm", "wavelength": 589.3, "index": 1.5,
  "width": 20, "screen": 24, "z": 104, "angle": 0,
  "cells": 1, "heights": [4, 4, 4, 4],
  "pixels": 24, "side": 200, "seed": 1337
}
```

- Coordinates use mm with a centred square source of side `width` at z = 0. The centred square detector of side `screen` is at absolute z coordinate `z`. The wavelength in nm labels the single assumed refractive index. Air has index 1. Positive `angle` in degrees tilts the input toward +x in the xz plane.
- `heights` contains (cells + 1)² absolute exit z values, ordered left to right (+x), top to bottom (+y). Each cell has top row A, B and bottom row C, D. Facets ABD and ADC share the AD diagonal. Vertices must lie strictly between the entrance and screen. Max slope is the largest Euclidean facet gradient.
- A seeded Mulberry32 generator jitters one equal-power ray inside each of side² equal-area strata at the entrance. Snell refraction there gives an internal ray x = x₀ + kz with constant y. The tracer visits crossed cells in propagation order. It intersects each triangle plane, checks the local triangle bounds and uses the earliest outward intersection. Exact diagonal ties prefer ABD. The geometric facet normal sets the refracted direction into air. Transmission is ideal below the critical angle. The model stops at first exit, omitting secondary surface crossings, side refraction, reflections, absorption, diffraction and polarisation.
- Each hit deposits its entire weight in one detector bin. The row-major output `image` gives incident flux per mm², with no blur, exposure adjustment or peak normalisation. Multiplying its sum by `pixelAreaMm2` yields `hit / incident`. `ms` covers scene preparation, tracing and irradiance conversion, excluding process startup, file I/O and JSON parsing/serialization.
- Every incident ray has one outcome. `hit` lands inside the screen. `miss` transmits outside the screen or travels away from it. `tir` encounters total internal reflection. `lost` leaves the plate through a side before the shaped exit. `invalid` fails numerically. These counts sum to `incident`. A malformed input scene raises an error before sampling.

## 中文说明

将上面的平板示例保存为 `scene.json`，与 `trace.mjs` 一起放入空目录。运行 `node trace.mjs scene.json linear.json`。验证器只读取几何、玻璃折射率、光源、屏幕和采样参数。未知字段会被拒绝。先保存线性照度，再单独载入目标评分。

坐标以毫米计，入口在 z = 0，屏幕位置 z 和各顶点高度均为绝对值。波长单位为纳米，入射角单位为度，正角朝 +x 方向倾斜。高度按从左到右、从上到下排列。每个方格沿左上到右下的对角线切成两个三角形。验证器对入口分层随机采样，沿光路求三角面交点，根据面法线折射，每条命中光线只计入一个像素。模型假设透射无损，忽略吸收、衍射、偏振、二次相交和多次反射。

入射总通量设为 1。图像数值为单位面积接收的入射通量，像素值之和乘以单个像素面积即为屏幕通光率。示例中 20 × 20 mm 平板的光斑内照度应为每平方毫米 1/400。每条光线仅计入命中、未命中、全反射、侧边逸出或数值失败中的一项。输入几何无效时，程序在采样前报错。
