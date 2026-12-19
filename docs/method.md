# From a drawing to an exit surface

A uniform beam carries unit power. The entrance square is 20 mm wide, so the incident irradiance is 0.0025 per mm². The screen spans 24 mm in each direction. Its 64 × 64 pixels each cover 0.140625 mm². The white diffuse wall is represented by incident irradiance. Viewing angle and camera response are outside the model.

## Forward model

The assumed wavelength is 589.3 nm. Air has index 1 and the plate 1.5. At normal incidence the planar entrance at z = 0 leaves the direction unchanged. For each sampled (x,y), a uniform tensor cubic B-spline gives the exit height h in millimetres and both derivatives p and q. The outward normal is proportional to (−p, −q, 1). Let s = p² + q². For incident direction (0,0,1), vector Snell refraction gives

```text
r = sqrt(1 − 1.25 s)
F = (1.5 − r) / (1 + s)
outgoing direction = (F p, F q, 1.5 − F)
K = F / (1.5 − F)
hit = (x, y) + (4 + wall_gap − h) K (p, q)
```

The browser keeps the exit position and directional ratios. Every wall change recalculates hits, visibility, tent deposition and power. A 90° rotation permutes control heights about the optical axis and launches a fresh trace through that surface. Changing beam incidence is a separate mesh experiment.

The primary model rejects nonpositive critical radicands, counting the exact grazing boundary with TIR. The constrained slope bound keeps designs away from it. Each viable hit spreads its power across four pixels with bilinear weights. At a screen edge the surviving weights are clamped to conserve energy, and hits beyond the aperture of the detector are misses. The image integral is the hit fraction. The [mesh implementation](../verify/README.md) uses a different PRNG, intersection and pixel filter. Oblique source rays can escape out a side. Every run checks the disjoint power ledger.

## Optimisation

[optics.mjs](../site/optics.mjs) supplies the spline, refraction and target functions. [solver.mjs](../site/solver.mjs) implements the reverse pass directly. For each ray it differentiates tent weights, hit coordinates, K and local spline basis contributions. The direct height term differentiates the remaining distance to the wall. The slope terms include dK/ds. Gradients are piecewise, with no derivative assigned to a change of visibility.

The input mask is a unit-sum probability distribution. The rendered image is multiplied by pixel area without renormalising lost light. At each scale, sum the squared differences between square roots of pixel powers after adding 0.045 divided by the pixel count to each. The next coarser level uses separable [1,3,3,1]/4 reductions per axis with clamped edges, weighted 0.85 times its predecessor down to 4². The reverse pass uses the transpose reductions. Reported TV is a separate score.

The search uses L-BFGS with ten correction pairs, an additive multigrid preconditioner and a backtracking line search. Dyadic knot insertion preserves both height and normal. Every scale has new stratified samples held fixed within that stage.

| Run | Control grid widths | Rays per axis | Iteration budgets |
|---|---|---|---|
| Preset 64² | 7, 11, 19, 35 | 96, 128, 160, 192 | 24, 32, 44, 60 |
| Sketch 32² | 7, 11, 19 | 50, 76, 100 | 12, 15, 18 |

The smooth mode constrains coefficients to [2,8] mm. With knot pitch d = 20/(n−3), component differences divided by d must stay within ±0.35. Pure and mixed second differences divided by d² must stay within ±0.18 per mm. Nonnegative partition-of-unity spline bases bound the matching continuous derivatives. Second derivatives are a bending proxy. They are not a manufacturing tolerance. A penalty adds six times the summed squared pure second differences divided by d⁴ and the number of control points. A trial must deliver at least 98.5% of training power to the whole screen at the design gap. This floor does not apply when a visitor moves the wall.

Free mode removes these design bounds, penalty and power guard, retaining numerical validity and positive thickness. The repeat starts with up to ±0.005 mm control noise and seed 1777 instead of 42. Stage seeds advance by 773. The step counter records accepted steps. Rejected line searches can shorten a run. The preset archives retain early steps, every fourth step, stage ends and the final state. Bloom contains 38 stops through step 121. The sketch worker returns every accepted step and can be terminated independently.

## Independent checks

- `npm test` covers scalar Snell angles, displacement, uniform flat power, knot insertion, isolated execution, both facet normals, side escape, TIR, invalid inputs, two different strokes, wall projection and agreement between the published replay and exported geometry.
- A seeded 13²-ray CPU case uses a tilted surface and a local perturbation. With ±10⁻⁶ mm central differences, the worst absolute disagreement across 49 coefficients was 3.14 × 10⁻¹⁰. This is one fixed differentiable case. It does not establish accuracy at visibility or bin boundaries.
- `npm run solve` creates checkpoints and training summaries. `npm run bench` runs `bench/verify.mjs` and only then `bench/score.mjs`. Every mesh run starts in a fresh directory containing only the independent tracer and an anonymous JSON scene. Node's file permissions allow reads of those two inputs and writing a linear result. No target files or solver cache enter that directory.
- The [report](results.md) keeps flat, free, smooth and repeated designs at the same energy. It includes raw linear arrays, per-outcome counts and elapsed CPU wall times. Benchmarks used a Ryzen 5 5600GT and Node 22.19.0 on Windows. Timings vary with system load.
- To reconstruct the browser's **96.67%**, run `node qa/recount.mjs`. It tests the five petal ellipses in Cartesian coordinates, independently of the solver's angular mask. The 924 pixels above 10% of peak select 0.9666597953991851 of incident flux after multiplying the [saved primary irradiance](data/linear/bloom-smooth-primary.json) by pixel area. Browser tests compare that calculation with the actual readout.
- For the demo's amber false colour, x = I/(I+0.005) maps to 8-bit RGB (14 + 375 x^0.86, 18 + 307 x, 24 + 310 x²), clamped on display. The screen view interpolates the 64² raster. No frame-dependent stretch is used. The comparison figure uses a fixed greyscale curve documented alongside it. The target pad separately shows the desired relative brightness.
- The browser draws 78 illustrative rays plus 24 when inspecting a patch. The section shows a projected centre slice. Distances and relief in the schematic are exaggerated independently. The optical calculation always uses millimetres.

## What can go wrong

Orbit loses stroke definition. Even the free mesh has TV 0.1062, increasing to 0.1355 with smoothing. A sketch near a boundary or finer than the 32² design grid can blur or converge early. A 2° change in illumination shifts Bloom far from the original region. Surface ripples can redistribute light even at high throughput.

The model neglects Fresnel and bulk losses, multiple reflections, surface re-entry, diffraction, interference, polarisation, dispersion and roughness. Results do not predict fabrication yield. No physical plate, calibrated photograph, mobile hardware test or cross-browser survey was available. Mobile checks use a touch-enabled Chrome viewport. Timing measurements concern computation only.
