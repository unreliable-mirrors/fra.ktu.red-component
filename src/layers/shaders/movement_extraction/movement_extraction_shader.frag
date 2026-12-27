#version 300 es
// Single pixels of a texture can be read only in this version of the language, in which the colour is `finalColor`.
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;

/** What was there earlier, and nothing around its place. */
uniform highp sampler2D uEarlier;
/** 0 before there is an earlier picture. Then nothing has moved. */
uniform int uKnown;
/** Where it is, as left, top, width and height, in pixels of the picture. */
uniform vec4 uPlace;
/** How large the pixels of its texture are. */
uniform float uPixel;

uniform float uThreshold;
uniform float uSoftness;
uniform float uStrength;
uniform int uShow;
uniform vec4 uColor;
uniform vec4 uRestColor;
uniform vec4 uDryWet;

float largest(vec4 v)
{
    return max(max(v.r, v.g), max(v.b, v.a));
}

/** Exactly the pixel that was here, as a mixture with those beside it would count as movement. */
vec4 earlierAt(vec2 pixel)
{
    vec2 there = pixel - uPlace.xy;
    if (any(lessThan(there, vec2(0.0))) || any(greaterThanEqual(there, uPlace.zw))) {
        return vec4(0.0);
    }
    return texelFetch(uEarlier, ivec2(there / uPixel), 0);
}

void main()
{
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 earlier = uKnown == 1 ? earlierAt(middleOfPixel(vTextureCoord)) : oTex;

    // As the colours are multiplied by alpha, a shape on nothing is a difference too, a black one in alpha alone. What is
    // half transparent changes only half as much, and counts as much as what is opaque.
    vec4 difference = abs(oTex - earlier);
    float opacity = max(oTex.a, earlier.a);
    float changed = opacity > 0.0 ? largest(difference) / opacity : 0.0;

    float low = max(uThreshold - uSoftness, 0.0);
    float high = uThreshold + uSoftness;
    float moves = high > low ? smoothstep(low, high, changed) : float(changed > low);

    vec4 rest = uRestColor * oTex.a;
    vec4 tex;
    if (uShow == 2) {
        // Light in the colours of the change, also where there is nothing any more.
        vec4 light = opaqueEnough(difference) * uStrength * moves;
        light *= min(1.0, opacity / max(light.a, 0.00001));
        tex = light + rest * (1.0 - (opacity > 0.0 ? light.a / opacity : 0.0));
    } else {
        // What is there now, so nothing where it was before.
        vec4 shown = uShow == 1 ? vec4(uColor.rgb * oTex.a, oTex.a) : oTex;
        tex = mix(rest, shown, min(moves * uStrength, 1.0));
    }

    //DRY/WET
    finalColor = dryWet(oTex, tex, uDryWet);
}
