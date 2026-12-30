# Transient Dual Scattering

![A light pulse crossing blond hair at three moments](docs/hair-time.webp)

`JavaScript` · `WebGL 2` · `Web Workers` · `Node.js`

What does hair look like when you hit it with a picosecond light pulse? This extends the dual scattering approximation to time, with closed-form time responses, a Monte Carlo reference to check them against and a real-time WebGL 2 renderer.

## Running

The renderer needs WebGL 2 and any local web server:

```sh
git clone https://github.com/wesmorosan/transient-hair-scattering
cd transient-hair-scattering
python -m http.server 8000
```

Then open `http://localhost:8000/web/`. Drag to turn the head and move the slider through time.

The tests and the experiment need Node.js 20 or later and no packages:

```sh
node --test                 # 20 tests, a few seconds
node experiment.mjs         # one million photons for each hair color
node experiment.mjs blond   # one hair color
```

Results are written to `results/`.

## How it works

Dual scattering answers how bright hair is once the light has settled. The extension adds one assumption: the distance between two fiber crossings is random, with an exponential distribution. Every crossing then costs time as well as energy, and the series has a closed form. Time is measured in units of the average gap between two fibers divided by the speed of light.

| Function | Model |
|---|---|
| `series` | The original series spread over time. Integrates exactly to the steady result |
| `resummed` | Every number of reversals, which gives a modified Bessel function |
| `aimed` | Treats the first scattering event separately. The most accurate version |
| `delay` | How late forward-scattered light arrives |
| `walk` | The reference: a random walk through parallel fibers with Fresnel reflection, refraction and melanin absorption |

## Accuracy

Average error of the whole time curve against the reference, one million photons for each color:

| Hair | `series` | `resummed` | `aimed` |
|---|---:|---:|---:|
| Platinum | 85% | 64% | 24% |
| Blond | 180% | 112% | 24% |
| Red | 226% | 112% | 15% |
| Brown | 238% | 99% | 9% |
| Black | 172% | 41% | 5% |

These numbers are for a flat, deep layer of parallel fibers with light arriving straight on.

## Repository layout

| Path | Contents |
|---|---|
| `web/demos/lib/hairtime.js` | The model and the reference simulation |
| `web/demos/lib/groom.js` | The procedural hairstyle |
| `web/demos/hair-time.js` | The renderer |
| `web/demos/hair-response.js` | Interactive comparison of model and reference |
| `model.test.mjs` | Energy conservation, limits, and agreement of the time formulas with their steady totals |
| `experiment.mjs` | Reproduces the table above |

## Known issues

- `delay` is right only within about a factor of three.
- Curls, crossing strands and grazing light are not part of the measurement.
- The renderer uses simplified fiber lobes and a few brightness factors chosen by eye. The accuracy table applies to the time formulas and not to the image.

## References

1. A. Zinke, C. Yuksel, A. Weber, J. Keyser. [*Dual Scattering Approximation for Fast Multiple Scattering in Hair*](https://doi.org/10.1145/1360612.1360631). ACM Transactions on Graphics 27(3), 2008. The steady model that this project extends
2. E. d'Eon, G. Francois, M. Hill, J. Letteri, J.-M. Aubry. *An Energy-Conserving Hair Reflectance Model*. Computer Graphics Forum 30(4), 2011. Source of the melanin absorption values
3. J. Abate, P. P. Valkó. *Multi-Precision Laplace Transform Inversion*. International Journal for Numerical Methods in Engineering 60, 2004
4. A. Jarabo et al. *A Framework for Transient Rendering*. ACM Transactions on Graphics 33(6), 2014

## License

[MIT](LICENSE)
