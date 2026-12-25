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
- Known bugs are tests that are expected to fail. When you fix one, its test says so: then take it out of
  `KNOWN_BUGS`, or make its `test.failing` a `test`.
- The browser is found by itself. To use another, put its path in `TEST_BROWSER`.

## Publishing

**Every push to `master` publishes a new alpha, if the tests pass** (`0.1.0-alpha.<run number>`, tag `alpha`).
The editor pins an exact version, but fomeprint's deploy takes the newest one by itself, so don't remove or rename anything that
`src/index.ts` exports, or a field of a saved scene, without checking both apps.

## Licence

VMMU-EULA-1.0, see [LICENSE](LICENSE).
