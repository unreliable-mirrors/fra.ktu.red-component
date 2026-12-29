# fra.ktu.red-component

The renderer of [fra.ktu.red](https://fra.ktu.red): layers, shaders, modulators and signals,
drawn with PixiJS. It is a library, published to npm as `fra.ktu.red-component`.

Used by:

- [fra.ktu.red.2](https://github.com/unreliable-mirrors/fra.ktu.red.2), the editor;
- fomeprint, which uses only this library.

## Working on it

Needs [Bun](https://bun.sh).

```sh
bun install
bun run build      # types, and the shaders written into dist/
```

To try a change in the editor before publishing it, see the editor's README.

### Tests

```sh
bun run test            # everything, in about half a minute; needs Chrome or Edge
bun run test:fast       # signals, modulators and the data store, without a browser
bun run test:pictures   # writes the reference pictures again
```

- `tests/pictures/` has a reference picture for each shader, with its default values. A picture that differs
  fails the test, and leaves the new one and the difference in `tests/failures/`. On GitHub, they are kept
  with the run.
- **After adding a shader, or changing one on purpose,** write the pictures again, look at them, and commit them.
  Default values that are picked at random get fixed ones in `tests/support/scenes.ts`.
- Known bugs are tests that are expected to fail. When you fix one, its test says so: then make its `test.failing` a
  `test`.
- The browser is found by itself. To use another, put its path in `TEST_BROWSER`.

### On a graphics card

The tests draw without a graphics card, and real ones round differently. This draws the reference pictures with one, and
some movements and scenes of 1920 x 1080 too, and compares them with what is drawn without. It takes about two minutes:

```sh
bun run check:card amd   # or nvidia, intel, or default for the one that the browser takes by itself
```

- It names the card, and stops if the browser uses another one. Close what else is busy, or the frames per second are too low.
- Look at `tests/cards/<card>/index.html`: without the card, with it, and the difference, the worst first. A few pixels on edges
  and thresholds are rounding. Specks, stripes, other colours, holes and ghosts are not. The reference pictures stay as they are.
- What begins with `--` after the card goes to the browser, for a computer that needs it: `bun run check:card intel --use-angle=gl`.
- `bun run check:card firefox` draws in Firefox, which `TEST_FIREFOX` names, with the card that it takes by itself. It is slower
  than Edge on the same card.
- The cards are in `tests/support/cards.ts`, what moves in `movements.ts`.

### Places in a shader

A shader gets a picture of only the visible part of its layer, with room around it when an Outer Stroke, a
Drop Shadow, an Outer Glow, an Anaglyph, a Drip, a VHS, Edges, a Xerox, an Engraving or a Blur or HSB Blur needs that. They ask for it through `padding`, and `helpers/room.ts` counts it for the shaders on the scene.
`place.frag`, which is in front of every shader too, has what stays in place all the same:

- `pixelAt(vTextureCoord)` is the pixel counted from the corner of the layer, or of the scene for a shader on the scene.
  Grids and noise start from it. Cells, blocks and lines begin at 0, so that those of different shaders line up.
- `coordOf(pixel)` is the way back, for reading the texture there.
- `insideArea(coord)` is for whatever reads around a pixel: beyond an edge it gives the edge.
- What of a layer is outside the scene isn't in its picture. A shader that needs it lets PixiJS draw it by setting
  `clipToViewport` to false, see Kaleidoscope.

`Blurred` gives the picture, blurred as far as you like at little cost: its colours for Blur, or only its shape for whatever lies around it.
A shader that reads it with `blurred_picture.frag` is faster, and works a narrow blur out by itself. See Blur. `BlurringShader` finds out
how far a blur goes past its layer. HSB Blur first draws pictures of the hue and of the other parts, and blurs those.
`ShapeBehindShader` puts that shape behind the picture, in one colour: see Drop Shadow and Outer Glow.
`NearestEdge` finds how far the nearest edge of a shape is, up to 2000 pixels, at a cost that hardly grows with the distance: see Outer Stroke.
`EdgeFinder` finds the edges in a picture, by colour and by alpha: how strong each is, the thin line through it, and how far the nearest line is.
A shader reads them with `edge_data.frag`: see Edges.

### Earlier pictures

A shader that shows something of a moment ago has `EarlierPictures` in `helpers/earlier_pictures.ts`, see Onion Skin. `keep`,
called in each drawing, copies what the shader gets every so many steps of 1/30 second of the scene's time, and `get`
gives those that were made before this step, with their places in the scene. How often the scene is drawn changes nothing.
`at` gives the one of so many steps ago, for a shader that keeps each step, see Movement Extraction.

- They are gone when time jumps back, and when the scene gets another size, and while the shader or its layer is hidden.
- If the layer can be elsewhere by now, the shader has to say where it draws, or it would be cut off.
- Such a shader extends `EarlierPicturesShader`, which takes care of both.
- A shader that goes on from its own last result, see Datamosh and Feedback, extends `LastResultShader` instead. It says how the result of a
  step is drawn from the one before, in `drawResult`, and the rest is done: the result is made once for each step, is as large as
  the scene, and begins afresh with the true picture when time jumps, when `refresh` asks for it, and when the picture of a layer
  has only now been loaded. `step.now("name", …)` and `step.earlier("name")` are for other textures that the next step needs.
  `step.steps` is more than 1 if nothing was drawn for some steps, so that a slow computer can make up for them.
- A shader that needs many of them gives `EarlierPictures` a `SharedTextures`: the copies lie side by side in four textures, and are
  smaller than a large scene, so that they take 134 MB at most. ADR 0016 in the docs has why. Time Slice does so, extends
  `RememberingShader` itself, and gets the exact time of each copy from `getAll`. Where nothing changed it shows the picture of now,
  which is as sharp as ever.
- **An app that draws a scene from its start while it also shows it,** such as for an export, calls
  `const end = keepPicturesApart(sceneStateId)` before, and `end()` after. The pictures of what is shown wait meanwhile.

### Finding movement

Datamosh finds where each block of the picture was in the step before: first roughly in small pictures (`coarse.frag`), then to a
part of a pixel (`fine.frag`). ADR 0015 in the docs has why, and how well it does. A movement is two numbers of 16 bits in the
four channels of a pixel, see `movement.frag`, as not every graphics card can draw floats.

### Noise

`randomAt(place)` in `noise.frag` gives three random numbers for a pixel, a cell or a line, and others whenever `uTime`
changes. For noise that moves, `randomAt(place, moment)` gives others in each `moment`, a whole number that comes from the
scene's time, so that the preview and every export show the same: see VHS and Xerox. A shader that needs it puts it before its own
code (`noise + fragment`, see Montecarlo), and then writes to `finalColor` instead of `gl_FragColor`.

### Colours in a shader

The colours in a texture are multiplied by alpha. `premultiplied.frag` is put in front of every shader, and has what
that needs:

- `ownColour(tex)` is the colour without its transparency, for whatever looks at a colour or changes it. Multiply the
  new one by alpha again.
- To make something more transparent, multiply all four channels, not only alpha.
- `opaqueEnough(tex)` is for colours that come from elsewhere than their alpha.
- The picture of a background is one white pixel, which all of them share, unless its colour is see-through. A shader that
  reads another layer multiplies what it reads by `uOtherTint`, see RGBlend.
- Every shader ends with `gl_FragColor = dryWet(before, after, uDryWet);`.

## Publishing

**Every push to `master` publishes a new alpha, if the tests pass** (`0.1.0-alpha.<run number>`, tag `alpha`).
The editor pins an exact version, but fomeprint's deploy takes the newest one by itself, so don't remove or rename anything that
`src/index.ts` exports, or a field of a saved scene, without checking both apps.

## Licence

VMMU-EULA-1.0, see [LICENSE](LICENSE).
