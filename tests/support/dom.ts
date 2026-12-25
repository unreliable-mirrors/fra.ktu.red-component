// The library defines its component as soon as it is imported. That is all of the browser it needs for the tests that
// don't draw.
const nothing = globalThis as any;
nothing.HTMLElement ??= class {};
nothing.customElements ??= { define() {} };
