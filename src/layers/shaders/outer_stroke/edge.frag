#version 300 es
// The edge of a shape: it is wherever alpha is the threshold or more. This is in front of both shaders of the Outer Stroke.
precision highp float;
precision highp int;

out vec4 finalColor;

uniform vec4 uInputClamp;
uniform sampler2D uTexture;
uniform float uAlphaThreshold;
/** How many pixels of the picture a cell is wide and high. */
uniform int uCell;
/** From the picture's first pixel back to that of the first cell. */
uniform ivec2 uMargin;

/** Further away than anything. */
const float FAR = 1e6;

/** With `texture`, a graphics card can't leave out the branches and loops that this is in. */
float alphaOf(ivec2 pixel)
{
    vec2 coord = clamp((vec2(pixel) + 0.5) * uInputSize.zw, uInputClamp.xy, uInputClamp.zw);
    return textureLod(uTexture, coord, 0.0).a;
}

/** How far it is from the middle of a pixel in the shape to where alpha falls below the threshold beside it. */
float leaveAlong(float alpha, float before, float after)
{
    float least = min(before, after);
    return least < uAlphaThreshold ? (alpha - uAlphaThreshold) / (alpha - least) : FAR;
}

/**
 * How far the shape goes on beyond the middle of a pixel, or less than 0 if the pixel isn't at its edge. The nearest pixel of
 * the shape is always one that is.
 */
float edgeBeyond(ivec2 pixel)
{
    float alpha = alphaOf(pixel);
    if (alpha < uAlphaThreshold) return -1.0;
    float x = leaveAlong(alpha, alphaOf(pixel - ivec2(1, 0)), alphaOf(pixel + ivec2(1, 0)));
    float y = leaveAlong(alpha, alphaOf(pixel - ivec2(0, 1)), alphaOf(pixel + ivec2(0, 1)));
    if (min(x, y) == FAR) return -1.0;
    // The distance to a slanted edge that is so far away to the side, and so far up or down.
    return min(x, y) == 0.0 ? 0.0 : x * y / length(vec2(x, y));
}

/**
 * A cell knows one pixel at the edge: how many cells away its cell is, which one of that it is, and how far the shape goes on
 * beyond it. All fits into 8 bits for each channel. It is 0 in a cell that knows none.
 */
vec4 encode(ivec2 cells, ivec2 within, float beyond)
{
    return vec4(vec2(cells + 128), float(within.y * 16 + within.x), 1.0 + round(beyond * 254.0)) / 255.0;
}

/** The pixel at the edge that `cell` knows, where cells are so many pixels wide. */
bool decode(vec4 known, ivec2 cell, int size, out ivec2 pixel, out float beyond)
{
    ivec4 bytes = ivec4(round(known * 255.0));
    pixel = (cell + bytes.xy - 128) * size - uMargin + ivec2(bytes.z % 16, bytes.z / 16);
    beyond = float(bytes.a - 1) / 254.0;
    return bytes.a > 0;
}
