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

## Publishing

**Every push to `master` publishes a new alpha** (`0.1.0-alpha.<run number>`, tag `alpha`).
The editor pins an exact version, but fomeprint's deploy takes the newest one by itself, so don't remove or rename anything that
`src/index.ts` exports, or a field of a saved scene, without checking both apps.

## Licence

VMMU-EULA-1.0, see [LICENSE](LICENSE).
