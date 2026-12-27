precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uFromColor1;
uniform vec4 uToColor1;
uniform float uThreshold1;
uniform vec4 uFromColor2;
uniform vec4 uToColor2;
uniform float uThreshold2;

uniform float uSoftness;
uniform int uOnlyHue;
uniform int uOnlySaturation;
uniform int uOnlyLightness;
uniform vec4 uDryWet;

vec3 rgb2hsv(vec3 c)
{
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c)
{
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

/** How much a colour matches, from 0 to 1. Without softness it is all or nothing, just as in Recolour. */
float matching(vec3 own, vec3 from, float threshold)
{
    if (uSoftness > 0.0) {
        vec3 difference = abs(own - from);
        float furthest = max(difference.r, max(difference.g, difference.b));
        float low = max(threshold - uSoftness, 0.0);
        float high = threshold + uSoftness;
        return high > low ? 1.0 - smoothstep(low, high, furthest) : 0.0;
    }
    return float(all(greaterThanEqual(own, from - threshold)) && all(lessThanEqual(own, from + threshold)));
}

/** What a matching colour becomes. */
vec3 recoloured(vec3 own, vec3 to)
{
    if (uOnlyHue == 0 && uOnlySaturation == 0 && uOnlyLightness == 0) {
        return to;
    }
    vec3 hsv = rgb2hsv(own);
    vec3 hsvTo = rgb2hsv(to);
    return hsv2rgb(vec3(
        uOnlyHue == 1 ? hsvTo.x : hsv.x,
        uOnlySaturation == 1 ? hsvTo.y : hsv.y,
        uOnlyLightness == 1 ? hsvTo.z : hsv.z
    ));
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec3 own = ownColour(oTex);

    float match1 = matching(own, uFromColor1.rgb, uThreshold1);
    float match2 = matching(own, uFromColor2.rgb, uThreshold2);

    // Above 0 where the second colour is nearer. Equally far is not nearer, however the distances are rounded.
    float nearer = distance(own, uFromColor1.rgb) - distance(own, uFromColor2.rgb);
    float second = uSoftness > 0.0 ? smoothstep(-uSoftness, uSoftness, nearer) : float(nearer > 0.0001);

    // Each pair gives way to the other only as far as that one matches too, so there is no seam between them.
    float amount1 = match1 * (1.0 - match2 * second);
    float amount2 = match2 * (1.0 - match1 * (1.0 - second));
    vec3 colour = own * (1.0 - amount1 - amount2)
        + recoloured(own, uToColor1.rgb) * amount1
        + recoloured(own, uToColor2.rgb) * amount2;

    // What matches nothing stays exactly as it is.
    vec4 tex = amount1 + amount2 > 0.0 ? vec4(colour * oTex.a, oTex.a) : oTex;

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
