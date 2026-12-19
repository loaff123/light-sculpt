# Inverse optics

[**Open the interactive demo**](https://loaff123.github.io/light-sculpt/) · [简体中文](#简体中文) · [Numerical results](docs/results.md) · [Method and checks](docs/method.md)

A flat plate puts 32.48% of the incoming light inside this flower. Changing only the exit surface raises that to **96.91%** in an independent simulation with 1,048,576 rays.

Choose **Shape the glass** to watch the square beam turn into five petals. Pause and drag the step slider, then move the wall away from 100 mm. The glass stays fixed while the petals split and blur.

[![A simulated amber beam passes through a shaped glass plate. The target drawing is on the left and the calculated light is on the right.](docs/desktop.png)](https://loaff123.github.io/light-sculpt/)

[Mobile screenshot, 390 × 844](docs/mobile.png) · [45-second storyboard and three test cases](docs/demo.md)

## Try a different design

- Draw on the target with a finger or mouse. The first stroke replaces the preset. **Shape the glass** starts a 32 × 32 CPU optimisation in a Web Worker. Cancel, edit and restart locally. No sketch is uploaded.
- Bloom, Orbit and Stars replay saved 64 × 64 optimisations. Each stop contains actual spline coefficients. The browser traces 65,536 rays at the selected step. Moving the wall projects the same exit points and directions onto a new plane.
- **Inspect rays** highlights one patch. Drag on the glass to follow the hits. Section cuts through the centre, Mesh shows the exit surface, and the angle button rotates the plate in 90° increments. Reset restores flat glass and a 100 mm gap.
- Use Space to play or pause outside controls. Use arrows on the sliders or focused inspection view. In the drawing area, use arrows and Enter to place dots. The language switch preserves the experiment.

## What I built and checked

I wrote a cubic B-spline ray tracer, its reverse derivatives and a coarse-to-fine optimiser in JavaScript. A second renderer receives a triangular height mesh and optical settings in an isolated directory. It saves linear irradiance before a different program loads the targets. The [exported mesh](docs/data/bloom.json) uses millimetres.

| Bloom at 100 mm | Light in target | Screen throughput | Normalised image error ↓ |
|---|---:|---:|---:|
| Independent flat plate | 32.48% | 100.00% | 0.6784 |
| Browser, shaped spline | 96.67% | 100.00% | 0.0521 |
| Independent shaped mesh | 96.91% | 100.00% | 0.0700 |

The two shaped results use different ray patterns, normals and pixel filters. The region includes pixels above 10% of peak target brightness. Both power percentages use **incident** flux. Image error is total variation after normalising the two images separately. A 2 µm surface ripple left 96.12% of the light in the flower but raised error to 0.2108. The location of light within each petal matters.

These are geometric optics simulations. The wavelength, index, loss model and source are assumptions. No glass was fabricated or physically tested. The diagrams exaggerate depth, draw a small illustrative sample and use fixed display exposure. See [model limits](docs/method.md) and the [full comparison](docs/results.md) for thin lines, new starts, tilt, distance, noise and resolution.

## Run and reproduce

Use Node.js 22.19.0 and npm 10.9.3. The demo and numerical code have no external runtime dependencies. The lockfile pins Playwright Core 1.56.1 for browser checks, which use an installed Google Chrome.

```sh
git clone https://github.com/loaff123/light-sculpt.git
cd light-sculpt
npm ci --ignore-scripts
npm test
npm run build
npm start
```

Open [the local demo](http://127.0.0.1:4183/light-sculpt/). In another terminal in the project root, run the checks below. On Windows, `npm.cmd` can replace `npm`.

```sh
npm run qa
node qa/recount.mjs
node qa/browser.mjs https://loaff123.github.io/light-sculpt/
```

To recompute every design and rebuild the comparison, run the following in order. These commands regenerate the saved replays and report, including machine-dependent timings. To experiment with the inputs, change the mask in [optics.mjs](site/optics.mjs) before running them. The browser sketchpad also works without a build.

```sh
npm run solve
npm run bench
npm test
npm run build
```

The build checks an allowlist and copies the static site unchanged to `dist/`. The `gh-pages` branch contains only that site, with repository-relative assets. [Independent verifier instructions](verify/README.md) explain how to trace your own downloaded mesh.

## Provenance and reuse

I generated the three masks analytically, simulated the surfaces and captured the running demo in Chrome. All arrays come from the code here. No experimental dataset, external artwork or pre-rendered screen image is needed. The [Mitsuba caustic design tutorial](https://mitsuba.readthedocs.io/en/stable/src/inverse_rendering/caustics_optimization.html) is background reading. This implementation uses its own solver and verifier.

The source, generated data and screenshots are available for inspection and reproduction of these checks. For other redistribution or commercial reuse, please ask first. Third-party development tools retain their own terms.

## 简体中文

[**打开交互演示**](https://loaff123.github.io/light-sculpt/) · [完整数据](docs/results.md) · [独立验证器](verify/README.md) · [手机截图](docs/mobile.png)

一块平板玻璃让 32.48% 的入射光落在花朵轮廓内。只改变出射面的形状，独立网格模拟中这个比例就升到了 **96.91%**。这个结果来自 1,048,576 条光线的计算，尚未制作玻璃或进行实物测试。

点击右上角的「中文」，再点「塑造玻璃」。拖动优化步数可以看到玻璃表面和光斑一起变化。把墙从 100 mm 移开，花瓣会变形。移动墙面时，程序用每条光线的实际出射点和方向重新计算交点。

- 在目标区直接画画，第一笔会替换预设。点击「塑造玻璃」后，本机的 Web Worker 用 CPU 进行 32 × 32 优化。可以取消、修改和重算，草图不会上传。
- 花朵、轨道和星群回放的是 64 × 64 优化过程中保存的曲面参数。浏览器实时追迹 65,536 条光线。选择「追踪光线」后，在玻璃上拖动即可查看局部光线的落点。剖面、网格和旋转按钮可用于观察曲面。重置恢复平板和 100 mm 墙距。
- 空格键播放或暂停，方向键控制滑块。在画板上用方向键移动、回车键画点。切换语言保留当前状态。

我用 JavaScript 实现了三次 B 样条曲面、可微光线追迹和逐级细化的优化器。另一个程序在隔离目录中只读取三角网格及光学、采样参数，先输出线性辐照度，再由评分程序读取目标。浏览器显示的 96.67% 与独立验证的 96.91% 使用不同的采样、法线和像素累积方法。

两个光能比例都以入射功率为分母。图像误差则将两幅图分别归一化后计算总变差距离。给曲面加入振幅 2 µm 的波纹，仍有 96.12% 的光落在目标区内，但误差从 0.0700 增至 0.2108。花瓣内部的明暗分布也会影响成像质量。

使用上方相同的命令即可复现。`npm run solve` 重新优化，`npm run bench` 先验证再评分，`npm test` 执行测试，`npm start` 启动本地演示。用已安装的 Chrome 运行 `npm run qa`。所有预设均由数学函数生成，数据来自模拟，截图来自运行中的网页。模型假设单色平行光和理想透射，忽略衍射、吸收、偏振和多次反射。光路图放大了曲面起伏，只画出少量示意光线。

源码、模拟数据和截图可用于查看与复现实验。其他再分发或商业使用请先联系我。第三方工具沿用各自的许可条款。
