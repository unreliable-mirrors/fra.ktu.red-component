#version 300 es
// Stands before the code of the shaders of HSB Blur. A blur mixes the hue, the saturation and the lightness each for itself, so
// they are first drawn as pictures of which a mean says something.
precision highp float;

uniform sampler2D uTexture;

out vec4 finalColor;

vec3 rgb2hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

/**
 * The hue, as the colour without the grey in it, and how much that is. Red, green and blue are three directions on the colour
 * circle, so a mean of these is a mean of directions: two reds give red, and opposite hues leave nothing. Greys and
 * what is transparent are 0 and don't count. None is below 0, so textures with 8 bits can hold them.
 */
vec4 hueOf(vec4 tex) {
    vec3 pure = tex.rgb - min(tex.r, min(tex.g, tex.b));
    return vec4(pure, max(pure.r, max(pure.g, pure.b)));
}

/** The saturation and the lightness, multiplied by alpha as the colours are, and alpha. */
vec4 tonesOf(vec4 tex) {
    return vec4(rgb2hsv(ownColour(tex)).y * tex.a, max(tex.r, max(tex.g, tex.b)), 0.0, tex.a);
}

