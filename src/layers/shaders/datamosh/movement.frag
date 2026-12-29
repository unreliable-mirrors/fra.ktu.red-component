#version 300 es
// Stands before the code of the shaders that find a movement or read one. Whole numbers need this version of the language, in
// which the colour is `finalColor`.
precision highp float;
precision highp int;

out vec4 finalColor;

/** In parts of a pixel, up to 512 pixels in each direction. */
const float MOVEMENT_PARTS = 64.0;
/** For what is less than a pixel. */
const float REST_PARTS = 32000.0;

/** Two numbers in 16 bits each, as not every graphics card can draw floats. */
vec4 packed(vec2 two, float parts)
{
    ivec2 whole = ivec2(clamp(floor(two * parts + 0.5) + 32768.0, 0.0, 65535.0));
    return vec4(whole.x >> 8, whole.x & 255, whole.y >> 8, whole.y & 255) / 255.0;
}

vec2 unpacked(vec4 bytes, float parts)
{
    ivec4 whole = ivec4(bytes * 255.0 + 0.5);
    return (vec2(whole.x * 256 + whole.y, whole.z * 256 + whole.w) - 32768.0) / parts;
}
