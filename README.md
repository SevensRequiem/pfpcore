# pfpcore

A layered profile-picture editor for webcore, breakcore, glitchcore, grunge and y2k looks. Runs in the browser on WebGL2, with no libraries and no build step.

Live at <https://sevensrequiem.github.io/pfpcore/>.

## Use

Open the page, drop or paste an image, stack effects on it and export. Press `?` in the app for every keybind.

- layers: image, text, shape, generator and adjust layers, each with a blend mode, opacity and a clip zone (shape or painted mask)
- effects: 47 shader effects in eight groups, every one with a `mix` slider and a randomise button
- presets: breakcore, glitchcore, webcore, dreamcore and databend stacks, plus `x` for a random stack
- tools: move, zone, brush, eraser, fx mask (paint any effect on by hand), magic wand, colour pick and magnets (the points that `rainbow aura` bends toward)
- export: PNG, a 2 second animated PNG, or a 4 second WebM
- projects: `ctrl+s` saves a `.pfpcore.json` with embedded images; load it back with the load button or by dropping it on the page

Animated effects loop over 2 seconds, so APNG and WebM exports loop cleanly.

## Effects

| Group | Effects |
|---|---|
| glitch | glitch blocks, slice tear, rgb split, pixel sort, bit rot, self displace, interlace, melt |
| retro | jpeg rot, pixelate, dither, crt, crt degauss, vhs, grain |
| grunge | light smear, dust & scratches, photocopy |
| y2k | liquid chrome, sparkle |
| color | color adjust, gradient map, threshold, posterize, invert, solarize |
| stylize | bloom, blur, sharpen, ghost echo, rainbow aura, halftone, edges |
| distort | wave, kaleidoscope, mirror, tile, bulge, swirl |
| alpha | sticker outline, drop shadow, color key, luma key, alpha fade, edge feather, edge glitch, shape mask |

Generators: solid fill, gradient, checker, stripes, tv static, plasma, sparkles, grid, test bars.

## Run locally

Open `index.html` straight from disk in Chrome, or serve the directory with any static server. Needs WebGL2.

## How it's built

- plain classic scripts under `js/`, loaded in order by `index.html`; no modules, so it still works from `file://`
- every effect is a GLSL fragment plus a param list in `js/fx/<group>.js`; the UI, randomise, presets and project validation all come from that list
- each layer renders into RGBA8 targets at document size, runs its effect chain, then blends onto the composite
- strict CSP: `script-src 'self'`, `connect-src 'none'`, no inline script. Project files are treated as untrusted and rebuilt from known keys with clamped values

To add an effect, add an entry to the matching `js/fx/<group>.js` with a name, params built from `N` / `C` / `O` / `B`, and a `vec4 fx(vec2 uv)` function. Each param `k` arrives as the uniform `u_k`.
