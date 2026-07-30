# When the Filter Lies

An interactive, scroll-driven 3D walkthrough of the study
**"Estimation-in-the-loop J2 formation-keeping: a Pareto characterization of
relative-navigation accuracy versus delta-V cost."**

Ten scenes in one continuous Three.js camera long-take: Earth's J2 bulge tearing a
formation apart, a controller chasing its filter's ghost estimate, 45,860 simulations
fanning out, the divergence cliff, the filter-consistency inversion that makes better
sensors look worse, the fix, and the 3–10 cm navigation knee.

- **Paper + code:** https://github.com/abc000cool/resonance-j2-eil
- **Author:** Ansh Pathak

## Stack

Static site, no build step. `index.html` plus `scene.js` (an ES module that pulls
Three.js r160 from jsDelivr). Everything is scroll-scrubbed: one `scene.js` world with
camera keyframes per section, damped scroll interpolation, additive-blended line and
sprite geometry, and instanced meshes for the simulation grid.

Degrades gracefully: no WebGL, or `prefers-reduced-motion: reduce`, falls back to a
static hero frame with all copy and counters revealed.

## Local development

```bash
python3 -m http.server 8899
# open http://localhost:8899
```

## Deploy

Static — any host works. On Vercel there is no build command and no framework preset;
the repo root is the output directory.
