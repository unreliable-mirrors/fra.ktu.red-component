#version 300 es
// How the drawings that find edges tell each other what they found, in 8 bits for each channel, as not every graphics card can
// draw floats. This is in front of all of their shaders, and of whichever reads them.
precision highp float;
precision highp int;

out vec4 finalColor;

/** The strongest edge is a white shape on nothing. */
const float MOST_STRENGTH = 1.5;
const float PI = 3.14159265;
const ivec2 NOWHERE = ivec2(-128);

/** `strength` and which way it goes up or down. */
vec4 packStrength(float strength, vec2 across)
{
    float parts = floor(min(strength / MOST_STRENGTH, 1.0) * 65535.0 + 0.5);
    float high = floor(parts / 256.0);
    // Both directions along a line are the same one, so it is half a turn.
    float turn = mod(floor(atan(across.y, across.x) / PI * 256.0 + 0.5), 256.0);
    return vec4(high, parts - 256.0 * high, turn, 255.0) / 255.0;
}

/** Also of what the graphics card mixed from four pixels. */
float strengthIn(vec4 stored)
{
    return (stored.r * 65280.0 + stored.g * 255.0) / 65535.0 * MOST_STRENGTH;
}

/** Across the edge, from its `turn` as a channel has it. */
vec2 acrossOf(float turn)
{
    float angle = turn * 255.0 / 256.0 * PI;
    return vec2(cos(angle), sin(angle));
}

/** Where the line is that goes through a pixel: so far from its middle, across the line. Up to 1 pixel to each side. */
float packOffset(float offset)
{
    return floor(offset * 127.0 + 128.5) / 255.0;
}

float offsetIn(float stored)
{
    return (stored * 255.0 - 128.0) / 127.0;
}

/**
 * What `nearest_line.frag` has to know of a line while it looks for the nearest: roughly where it is in its pixel, in 32
 * steps, and how much of it is seen, in 8.
 */
float packRoughly(float offset, float seen)
{
    return (floor(clamp(offset * 0.5 + 0.5, 0.0, 1.0) * 31.0 + 0.5) * 8.0 + floor(seen * 7.0 + 0.5)) / 255.0;
}

vec2 roughlyIn(float stored)
{
    float parts = floor(stored * 255.0 + 0.5);
    float steps = floor(parts / 8.0);
    return vec2(steps / 31.0 * 2.0 - 1.0, (parts - 8.0 * steps) / 7.0);
}

/** From the first pixel of a cell to the one that has its nearest line, or `NOWHERE`. */
ivec2 wayIn(vec4 stored)
{
    return ivec2(stored.rg * 255.0 + 0.5) - 128;
}

/** How far a line is that goes through the pixel at the end of `way`. Its piece there is a little longer than the pixel. */
float distanceTo(vec2 way, float turn, float offset)
{
    vec2 across = acrossOf(turn);
    vec2 to = way + across * offset;
    vec2 along = vec2(-across.y, across.x);
    return length(vec2(dot(to, across), max(abs(dot(to, along)) - 0.75, 0.0)));
}

/**
 * How opaque the picture is beside an edge, on the side where it is more. Also of something thin, or if it was blurred much.
 * `ends` are the middles of the last pixels of the picture, which go on beyond the edges of the scene.
 */
float opaqueBeside(sampler2D picture, vec4 ends, vec2 pixel, vec2 across, float distance)
{
    float most = 0.0;
    for (int i = 0; i < 4; i++) {
        vec2 away = across * (i < 2 ? float(i + 1) : distance * float(i - 1));
        for (float side = -1.0; side <= 1.0; side += 2.0) {
            vec2 at = clamp(pixel + side * away, ends.xy, ends.zw);
            most = max(most, textureLod(picture, at / vec2(textureSize(picture, 0)), 0.0).a);
        }
    }
    return most;
}
