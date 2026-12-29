// This is in front of the code of every shader too. A shader gets a picture of the visible part of what it is on, with
// room around it when an Outer Stroke, a Drop Shadow, an Outer Glow, an Anaglyph, a Drip, a VHS, Edges, a Xerox, an Engraving
// or a blur needs that. So a grid begins at `uOrigin`, or it moves over the picture.

uniform highp vec4 uInputSize;
uniform highp vec4 uInputPixel;
/** The upper left corner of the layer, or that of the scene if the shader is on the scene, in pixels of the picture. */
uniform highp vec2 uOrigin;
/** The middles of the first and the last pixel of what the shader is on, without the room around it. */
uniform highp vec4 uArea;

/** The middle of the pixel, worked out exactly: vTextureCoord is rounded differently in an export than on the screen. */
highp vec2 middleOfPixel(highp vec2 coord)
{
    return (floor(coord * uInputPixel.xy) + 0.5) / (uInputPixel.xy / uInputSize.xy);
}

/** The nearest place that belongs to the picture. What is around it in its texture doesn't. */
highp vec2 insideArea(highp vec2 coord)
{
    return clamp(coord, uArea.xy, uArea.zw);
}

/**
 * How large a cell or a block is. A signal can give any number: 0 counts as 1, as nothing can be divided by it, and below 0 it
 * is as large as above it.
 */
highp float sizeFrom(highp float size)
{
    return size == 0.0 ? 1.0 : abs(size);
}

/** The middle of the pixel, counted from where grids begin. */
highp vec2 pixelAt(highp vec2 coord)
{
    return middleOfPixel(coord) - uOrigin;
}

/** The way back: where in the texture that is, or the nearest place that belongs to the picture. */
highp vec2 coordOf(highp vec2 pixel)
{
    return insideArea((pixel + uOrigin) * uInputSize.zw);
}

