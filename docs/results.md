# Inverse optics · simulation results

Each row shows one drawing. From top to bottom they are Bloom, Orbit and Islands.
The six columns show **target**, flat mesh, free mesh, smooth spline, smooth mesh and smooth mesh with a new start and sampling pattern.

![Three drawings compared with the light from flat, free and constrained surfaces](data/comparison.png)

All panels use the same exposure. The 8-bit gray code is round(255 I / (I + 0.005)), with I in incident flux/mm².
The target has unit power spread across its pixels. A flat 20 mm square delivers 0.0025 in its interior.
Each of the 64 × 64 cells spans 0.375 mm. Nearest-neighbour enlargement is 3×. The scores use the linear arrays.

图中三行依次为花朵、轨道和星群。六列依次为目标、平板、无约束网格、平滑样条、平滑网格和重新初始化的平滑网格。所有图使用相同曝光。

## Shape and power

Pairs give **spline / independent mesh**. The spline uses 65,536 rays and tent deposition.
The mesh uses 1,048,576 fresh rays, 256 × 256 cells and direct pixel bins. Both use the same screen.

- TV is half the summed absolute difference after scaling each image to unit sum. Zero means identical normalized shape.
- ROI is incident power delivered to pixels above 10% of the target peak. Throughput counts hits anywhere on the screen.
- Cross TV compares the two renderers directly. Sampling, facet normals and deposition all affect it.
- Slope is the largest facet gradient norm. Minimum thickness is the smallest vertex height above the entrance plane.

每组数值先列样条渲染，再列独立网格验证。TV 越小越好。目标区域效率和总透过率均以入射功率为分母。

Run | TV | ROI | Throughput | Cross TV | Max slope | Min mm | Solve ms
---|---|---|---|---|---|---|---
bloom-flat | 0.6783 / 0.6784 | 32.48% / 32.48% | 100.00% / 100.00% | 0.0098 | 0.0000 | 4.0000 | 30
bloom-free | 0.0362 / 0.0559 | 98.03% / 98.34% | 100.00% / 100.00% | 0.0402 | 0.1756 | 3.9347 | 1127
bloom-smooth | 0.0521 / 0.0700 | 96.67% / 96.91% | 100.00% / 100.00% | 0.0360 | 0.1543 | 3.9430 | 755
bloom-repeat | 0.0523 / 0.0696 | 96.61% / 96.85% | 100.00% / 100.00% | 0.0354 | 0.1472 | 3.9414 | 732
orbit-flat | 0.8724 / 0.8724 | 11.43% / 11.43% | 100.00% / 100.00% | 0.0098 | 0.0000 | 4.0000 | 6
orbit-free | 0.0842 / 0.1062 | 93.26% / 95.15% | 100.00% / 100.00% | 0.0829 | 0.1751 | 3.5222 | 1008
orbit-smooth | 0.1130 / 0.1355 | 91.70% / 93.60% | 100.00% / 100.00% | 0.0899 | 0.1660 | 3.5353 | 706
orbit-repeat | 0.1103 / 0.1326 | 91.69% / 93.66% | 100.00% / 100.00% | 0.0900 | 0.1656 | 3.5262 | 658
islands-flat | 0.7805 / 0.7805 | 21.91% / 21.92% | 100.00% / 100.00% | 0.0098 | 0.0000 | 4.0000 | 2
islands-free | 0.0408 / 0.0535 | 97.35% / 97.80% | 100.00% / 100.00% | 0.0363 | 0.2626 | 3.3422 | 970
islands-smooth | 0.0806 / 0.0919 | 94.35% / 94.94% | 99.99% / 99.99% | 0.0363 | 0.2398 | 3.4018 | 467
islands-repeat | 0.0855 / 0.0950 | 94.33% / 95.03% | 100.00% / 100.00% | 0.0365 | 0.2316 | 3.3823 | 482

## Where the design struggles

Orbit asks a continuous surface to direct light into narrow strokes. Small changes in ray position move power across the stroke boundaries.
The free and smooth mesh TV scores are 0.1062 / 0.1355.
Their peak absolute axial second derivatives are 0.3216 / 0.1622 mm⁻¹, estimated by centered differences of sampled heights along x and y.
The smooth run limits bending at the cost of image fidelity. The free run also accepts a different number of steps, so this comparison does not isolate the effect of the penalty.
Repeat changes both the initial coefficients and sampling seed. It tests sensitivity to those changes together.

## Changing only the verification scene

Bloom uses the smooth design, a 100 mm gap measured from z = 4 mm and a normally incident beam.
The following changes share the baseline rays. Drift is TV relative to that baseline.
Ripple adds 0.002 sin(πx) mm to the mesh heights, with x in mm.

Change | TV | ROI | Throughput | Drift | Max slope | Min mm
---|---|---|---|---|---|---
Baseline | 0.0700 | 96.91% | 100.00% | 0.0000 | 0.1543 | 3.9430
Gap 90 mm | 0.1799 | 92.91% | 100.00% | 0.1721 | 0.1543 | 3.9430
Gap 110 mm | 0.1752 | 96.25% | 100.00% | 0.1690 | 0.1543 | 3.9430
Incidence +2° | 0.6767 | 40.63% | 99.48% | 0.6674 | 0.1543 | 3.9430
64² cells | 0.0770 | 97.13% | 100.00% | 0.0601 | 0.1546 | 3.9430
512² cells | 0.0712 | 96.94% | 100.00% | 0.0096 | 0.1542 | 3.9430
Ripple | 0.2108 | 96.12% | 100.00% | 0.2020 | 0.1509 | 3.9430
Reset heights to 4 mm | 0.6784 | 32.48% | 100.00% | 0.6644 | 0.0000 | 4.0000

The ripple is a counterexample to judging a design by useful power alone. It delivers 96.12% into the intended region, yet TV reaches 0.2108 because power moves within the petals.

Setting all vertices to 4 mm recovers the independent flat image exactly for the same rays.
The RMS vertex height changes between optimized sketches are bloom/orbit 0.2201 mm, bloom/islands 0.2659 mm, orbit/islands 0.2974 mm.

With jitter seeds 1337 and 8543, mesh-to-mesh TV is **0.0294** at 256² rays and **0.0042** at 1024². These are two paired observations. More trials would be needed for a confidence interval.

## Accounting for every ray

Each ray carries an equal fraction of the incident power. Exactly one outcome is recorded per ray.
A miss leaves the screen, a lost ray escapes through a side, TIR is total internal reflection and invalid marks numerical failure.
The largest absolute discrepancy between the integrated linear image and hit fraction was 4.88e-15.
Timings are single CPU runs in milliseconds. Mesh times exclude process startup and file I/O.

Scene | Incident | Hit | Miss | Side loss | TIR | Invalid | Trace ms
---|---|---|---|---|---|---|---
[bloom-flat](data/linear/bloom-flat.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 97.9
[bloom-flat-primary](data/linear/bloom-flat-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 27.3
[bloom-smooth](data/linear/bloom-smooth.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 98.8
[bloom-smooth-primary](data/linear/bloom-smooth-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 23.7
[bloom-free](data/linear/bloom-free.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 95.1
[bloom-free-primary](data/linear/bloom-free-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 15.5
[bloom-repeat](data/linear/bloom-repeat.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 99.5
[bloom-repeat-primary](data/linear/bloom-repeat-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 9.0
[orbit-flat](data/linear/orbit-flat.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 106.0
[orbit-flat-primary](data/linear/orbit-flat-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 9.7
[orbit-smooth](data/linear/orbit-smooth.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 120.9
[orbit-smooth-primary](data/linear/orbit-smooth-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 10.5
[orbit-free](data/linear/orbit-free.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 133.9
[orbit-free-primary](data/linear/orbit-free-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 10.9
[orbit-repeat](data/linear/orbit-repeat.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 99.2
[orbit-repeat-primary](data/linear/orbit-repeat-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 10.0
[islands-flat](data/linear/islands-flat.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 106.9
[islands-flat-primary](data/linear/islands-flat-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 9.5
[islands-smooth](data/linear/islands-smooth.json) | 1048576 | 1048519 | 57 | 0 | 0 | 0 | 104.1
[islands-smooth-primary](data/linear/islands-smooth-primary.json) | 65536 | 65532 | 4 | 0 | 0 | 0 | 16.4
[islands-free](data/linear/islands-free.json) | 1048576 | 1048554 | 22 | 0 | 0 | 0 | 100.8
[islands-free-primary](data/linear/islands-free-primary.json) | 65536 | 65535 | 1 | 0 | 0 | 0 | 11.0
[islands-repeat](data/linear/islands-repeat.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 113.1
[islands-repeat-primary](data/linear/islands-repeat-primary.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 8.6
[flat-ablation](data/linear/flat-ablation.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 105.3
[near](data/linear/near.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 120.7
[far](data/linear/far.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 106.5
[tilt](data/linear/tilt.json) | 1048576 | 1043133 | 189 | 5254 | 0 | 0 | 117.4
[mesh-64](data/linear/mesh-64.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 89.0
[mesh-512](data/linear/mesh-512.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 119.8
[ripple](data/linear/ripple.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 99.7
[low-a](data/linear/low-a.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 28.5
[low-b](data/linear/low-b.json) | 65536 | 65536 | 0 | 0 | 0 | 0 | 28.7
[high-b](data/linear/high-b.json) | 1048576 | 1048576 | 0 | 0 | 0 | 0 | 96.2

## Reproduction

Run `npm run solve`, then `npm run bench`. To rescore the archived linear data alone, run `node bench/score.mjs`.
The independent process starts in an empty temporary directory populated with only its script and anonymous scene JSON.
Node file permissions limit reads to those two files and writes to the output file. A later scoring process loads the targets.

The exported [Bloom mesh](data/bloom.json) is directly readable by `node verify/trace.mjs docs/data/bloom.json replay.json`.
Its heights are absolute z in mm. Vertex (i,j) lies at (20i/256 − 10, 20j/256 − 10, heights[257j+i]).
The x axis points right and y down. Each square uses the top-left to bottom-right diagonal. Wavelength is in nm.

[Saved losses and ray counts](data/history.json) · [Scene settings](data/manifest.json) · [All scores](data/results.json) · [Linear irradiance](data/linear/)
