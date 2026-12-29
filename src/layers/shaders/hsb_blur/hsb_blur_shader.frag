in vec2 vTextureCoord;

/** What `hueOf` gives, blurred by the radius of the hue, and by that of the lightness if it is larger. */
uniform highp sampler2D uHues;
uniform highp sampler2D uFurtherHues;
/** What `tonesOf` gives, blurred by the radius of the saturation, and by that of the lightness. */
uniform highp sampler2D uSaturations;
uniform highp sampler2D uLights;
/** For each, where the picture begins in it, in pixels of the picture, and how large its own pixels are. */
uniform highp vec3 uHuesPlace;
uniform highp vec3 uFurtherHuesPlace;
uniform highp vec3 uSaturationsPlace;
uniform highp vec3 uLightsPlace;
uniform int uIgnoreAlpha;
uniform vec4 uDryWet;

/** So little of the pixel itself counts too, so that there is always a colour where the blurred pictures have almost none. */
const float OWN = 1.0 / 255.0;
/** The same around a layer, for what is blurred as far as the lightness. */
const float FAINT = 0.1;

vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

vec4 partAt(highp sampler2D part, highp vec3 place) {
    // A narrow blur is as large as the picture, and to read it smoothly would blur it more.
    return place.z > 1.0
        ? smoothAt(part, vTextureCoord, place)
        : textureLod(part, (vTextureCoord * uInputSize.xy + place.xy) / vec2(textureSize(part, 0)), 0.0);
}

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 hues = partAt(uHues, uHuesPlace);
    vec4 saturations = partAt(uSaturations, uSaturationsPlace);
    vec4 lights = partAt(uLights, uLightsPlace);

    float alpha = oTex.a;
    float lightness;
    if (uIgnoreAlpha == 1) {
        // Only the colours are blurred, and the shape stays sharp.
        vec4 tones = tonesOf(oTex);
        hues += OWN * hueOf(oTex);
        saturations += OWN * tones;
        lights += OWN * tones;
        lightness = lights.y / max(lights.a, 1.0e-6) * alpha;
    } else {
        // Around a layer the lightness can reach further than the others, which would end there in a hard rim.
        float share = FAINT * (1.0 - lights.a);
        hues += share * partAt(uFurtherHues, uFurtherHuesPlace);
        saturations += share * lights;
        lightness = lights.y;
        alpha = lights.a;
    }

    // Between opposite hues there is none, so the colour is grey there instead of jumping from one to the other. The
    // little that is added is for where nearly nothing has a hue.
    vec3 hue = hues.rgb;
    float length = max(hue.r, max(hue.g, hue.b)) - min(hue.r, min(hue.g, hue.b));
    float agreement = length / max(hues.a + 0.001 * lights.a, 1.0e-6);
    float saturation = min(saturations.x / max(saturations.a, 1.0e-6), 1.0) * smoothstep(0.0, 1.0, agreement);
    vec4 color = vec4(hsv2rgb(vec3(rgb2hsv(hue).x, saturation, lightness)), alpha);

    finalColor = dryWet(oTex, color, uDryWet);
}
