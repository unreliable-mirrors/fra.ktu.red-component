#version 300 es
// This is in front of all shaders of Rainbow Halo. `textureLod` needs this version of the language, in which the colour of
// the pixel is `finalColor`. With `texture`, every loop would run to its end in Windows, and in every branch.
precision highp float;

/** How many pixels a block has across and down. */
uniform float uBlock;
/** The corner of the first one, in pixels of the picture. */
uniform vec2 uFirstBlock;
/** From places in the texture of the picture to those in the textures of the blocks. */
uniform vec2 uHuesScale;

/**
 * The hue as a plain number, from 0 for red up to 1 for red again. Greys have none, and count as 0. What is nearly grey
 * comes close to that, as its hue is only noise.
 */
float hueOf(vec3 colour)
{
    float most = max(colour.r, max(colour.g, colour.b));
    float strength = most - min(colour.r, min(colour.g, colour.b));
    if (strength <= 0.0) {
        return 0.0;
    }
    vec3 parts = (colour.gbr - colour.brg) / strength;
    float hue = most == colour.r ? parts.r : most == colour.g ? parts.g + 2.0 : parts.b + 4.0;
    return fract(hue / 6.0) * smoothstep(0.0, 0.08, strength);
}

/** Two numbers from 0 to 1, each in two channels. Averages of the channels are those of the numbers too. */
vec4 inChannels(vec2 numbers)
{
    vec2 shades = numbers * 255.0;
    return vec4(floor(shades) / 255.0, fract(shades)).xzyw;
}

vec2 fromChannels(vec4 channels)
{
    return channels.rb + channels.ga / 255.0;
}
