// The next picture that is kept: the last one, dragged along, with a little of the true one.
uniform sampler2D uTexture;
uniform sampler2D uEarlier;
/** 0 if there is none. Then this is the true picture. */
uniform int uKnown;

uniform highp vec2 uStart;
uniform highp float uResolution;
uniform highp float uBlock;
/** Of the true picture, from 0 to 1. */
uniform highp float uHealing;
uniform highp int uStep;

/** From 0 to just below 1, another one for each pixel and in each step, and the same on every graphics card. */
float randomAt(ivec2 pixel)
{
    uint number = uint(pixel.x) * 73856093u ^ uint(pixel.y) * 19349663u ^ uint(uStep) * 83492791u;
    number ^= number >> 13;
    number *= 1274126177u;
    number ^= number >> 16;
    return float(number & 65535u) / 65536.0;
}

void main()
{
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    vec4 truth = texelFetch(uTexture, pixel - ivec2(floor(uStart * uResolution + 0.5)), 0);
    if (uKnown == 0) {
        finalColor = truth;
        return;
    }
    vec2 rest;
    vec2 drag = dragAt(ivec2((vec2(pixel) + 0.5) / uResolution / uBlock), rest);
    // From beyond the edges of the scene its last pixels come in.
    ivec2 from = clamp(pixel + ivec2(drag * uResolution), ivec2(0), textureSize(uEarlier, 0) - 1);
    vec4 kept = texelFetch(uEarlier, from, 0);
    // Where nothing is left, what is there now is seen.
    if (truth.a > kept.a) {
        kept += truth * (1.0 - kept.a / truth.a);
    }
    // In whole levels, of 255. A part of one would be lost in 8 bits, and never heal. So it is a whole one now and then.
    vec4 missing = truth - kept;
    vec4 healed = floor(abs(missing) * uHealing * 255.0 + randomAt(pixel)) / 255.0;
    finalColor = kept + sign(missing) * min(abs(missing), healed);
}
