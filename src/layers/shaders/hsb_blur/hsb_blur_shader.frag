precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;
uniform float uHueRadius;
uniform float uSaturationRadius;
uniform float uLightnessRadius;
uniform int uIgnoreAlpha;
uniform vec4 uDryWet;

const float Pi = 6.28318530718;
const float uQuality = 4.0;
const float Directions = 16.0;
const float stepSize = Pi / Directions;
const float qualityStep = 1.0 / uQuality;

vec3 rgb2hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

/** Beyond an edge the picture goes on as it is at that edge, so that no edge fades. */
vec4 pictureAt(vec2 coord) {
    return texture(uTexture, clamp(coord, uInputClamp.xy, uInputClamp.zw));
}

/**
 * The hue as a direction on the colour circle, as long as the colour is strong: greys have no hue. Then how strong it
 * is, and alpha.
 */
vec4 hueOf(vec4 tex) {
    vec3 hsv = rgb2hsv(ownColour(tex));
    float strength = hsv.y * hsv.z * tex.a;
    return vec4(vec2(cos(hsv.x * Pi), sin(hsv.x * Pi)) * strength, strength, tex.a);
}

/** The saturation, which counts as much as the colour is opaque, and alpha. */
vec2 saturationOf(vec4 tex) {
    return vec2(rgb2hsv(ownColour(tex)).y, 1.0) * tex.a;
}

/** The lightness, multiplied by alpha as the colours are. */
float lightnessOf(vec4 tex) {
    return max(tex.r, max(tex.g, tex.b));
}

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 hueRadius = uHueRadius * uInputSize.zw;
    vec2 saturationRadius = uSaturationRadius * uInputSize.zw;
    vec2 lightnessRadius = uLightnessRadius * uInputSize.zw;
    vec2 alphaRadius = (hueRadius + saturationRadius + lightnessRadius) / 3.0;

    vec4 hues = hueOf(oTex);
    vec2 saturations = saturationOf(oTex);
    float lightness = lightnessOf(oTex);
    float alpha = oTex.a;

    for (float d = 0.0; d < Pi; d += stepSize) {
        for (float i = qualityStep; i < 1.001; i += qualityStep) {
            vec2 away = vec2(cos(d), sin(d)) * i;
            hues += hueOf(pictureAt(vTextureCoord + away * hueRadius));
            saturations += saturationOf(pictureAt(vTextureCoord + away * saturationRadius));
            lightness += lightnessOf(pictureAt(vTextureCoord + away * lightnessRadius));
            alpha += uIgnoreAlpha == 1 ? 1.0 : pictureAt(vTextureCoord + away * alphaRadius).a;
        }
    }

    float hue = hues.z > 0.0 ? atan(hues.y, hues.x) / Pi : 0.0;
    // Between opposite hues there is none, so the colour is grey there instead of jumping from one to the other. The
    // little that is added is for where nearly nothing has a hue.
    float agreement = length(hues.xy) / max(hues.z + 0.001 * hues.w, 1.0e-6);
    float saturation = saturations.x / max(saturations.y, 1.0e-6) * smoothstep(0.0, 1.0, agreement);

    float samples = uQuality * Directions + 1.0;
    vec4 color = vec4(hsv2rgb(vec3(hue, saturation, lightness / samples)), alpha / samples);
    // The lightness can be blurred further than alpha.
    color = opaqueEnough(color);

    gl_FragColor = dryWet(oTex, color, uDryWet);
}
