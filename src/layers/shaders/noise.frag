#version 300 es
// Stands before the code of a shader that needs random numbers. Whole numbers need this version of the language, in
// which the colour of the pixel is `finalColor`. They aren't rounded, so every graphics card draws the same noise.
precision highp float;
precision highp int;

uniform float uTime;

out vec4 finalColor;

/**
 * Three random numbers from 0 up to 1, but never 1, for each place (a pixel, or a cell) and each `uTime`. Neither places
 * nor times that are close together get numbers that are alike. This is PCG3D, from Jarzynski and Olano, "Hash Functions
 * for GPU Rendering" (2020).
 */
vec3 randomAt(vec2 place)
{
    uvec3 v = uvec3(ivec2(floor(place)), floatBitsToUint(uTime));
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.z;
    v.y += v.z * v.x;
    v.z += v.x * v.y;
    v ^= v >> 16u;
    v.x += v.y * v.z;
    v.y += v.z * v.x;
    v.z += v.x * v.y;
    return vec3(v >> 8u) / 16777216.0;
}

