in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform sampler2D uHues;
uniform vec4 uInputSize;
uniform vec4 uInputPixel;
uniform vec4 uInputClamp;

uniform float uBlock;
uniform vec2 uHuesScale;
uniform float uRadius;
uniform float uTurns;
uniform float uShift;
uniform float uArms;
uniform float uTwist;
uniform float uGlow;

uniform vec4 uDryWet;

const float PI = 3.14159265358979;
const float MOST_ARMS = 64.0;
// In all arms together. Rounded up, so that every arm has as many.
const float SAMPLES = 256.0;

vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

/** So many pixels away. Beyond an edge the picture goes on as it is at that edge. */
vec4 pictureAt(vec2 away)
{
    return texture(uTexture, clamp(vTextureCoord + away * uInputSize.zw, uInputClamp.xy, uInputClamp.zw));
}

/**
 * The colour of a pixel without its noise: the average of those beside it that are nearly the same. The turns make
 * every difference in hue larger, and greys would be full of specks.
 */
vec3 calmColour(vec4 tex)
{
    vec3 own = ownColour(tex);
    vec4 sum = vec4(own, 1.0);
    for (float x = -1.5; x < 2.0; x++) {
        for (float y = -1.5; y < 2.0; y++) {
            // Half a pixel and two and a half away, where four pixels meet: together that is all of 7 x 7 pixels.
            vec2 away = vec2(x, y);
            vec4 beside = pictureAt(2.0 * away - 0.5 * sign(away));
            vec3 colour = ownColour(beside);
            vec3 apart = colour - own;
            sum += vec4(colour, 1.0) * beside.a * max(0.0, 1.0 - dot(apart, apart) * 100.0);
        }
    }
    return sum.rgb / sum.a;
}

/** The average of the hues around a pixel, or its own where there are none. What is transparent has none. */
float hueAround(float own)
{
    // The hues are in blocks, from the upper left corner on. The last one across or down is that whose middle is still
    // in the picture. Beyond an edge the picture goes on as it is at that edge.
    vec2 block = uBlock * uInputPixel.zw;
    vec2 blocks = ceil((uInputClamp.zw + 0.5 * uInputPixel.zw) / block - 0.5);
    vec2 first = 0.5 * block;
    vec2 last = (blocks - 0.5) * block;

    float steps = ceil(SAMPLES / uArms);
    float samples = steps * uArms;
    vec2 sum = vec2(0.0);
    for (float i = 0.0; i < SAMPLES + MOST_ARMS; i++) {
        if (i >= samples) {
            break;
        }
        float arm = floor((i + 0.5) / steps);
        // Each arm has its places a little further out than the last, so that no two of them cross an edge at the same
        // moment, which would show as a step.
        float away = (i - arm * steps + fract(arm * 0.61803399 + 0.5)) / steps;
        // The first one points up.
        float angle = 2.0 * PI * arm / uArms - 0.5 * PI + uTwist * away;
        vec2 place = vTextureCoord + vec2(cos(angle), sin(angle)) * away * uRadius * uInputSize.zw;
        vec4 hues = texture(uHues, clamp(place, first, last) / uBlock * uHuesScale);
        sum += hues.rb + hues.ga / 255.0;
    }
    return sum.y > 0.0 ? sum.x / sum.y : own;
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 tex = oTex;

    if (oTex.a > 0.0 && uDryWet != vec4(0.0)) {
        vec3 own = ownColour(oTex);
        float hue = hueOf(calmColour(oTex));
        // Going from one hue to another as plain numbers runs through all those between: that is the rainbow.
        float moved = (hueAround(hue) - hue) * uTurns;

        // Where the hue isn't moved, the colour stays as it is. From there the rainbow fades in.
        float halo = smoothstep(0.0, 0.06, abs(moved));
        float glow = max(uGlow, 0.0) * smoothstep(0.0, 0.4, abs(moved));

        float light = max(own.r, max(own.g, own.b));
        float saturation = light > 0.0 ? 1.0 - min(own.r, min(own.g, own.b)) / light : 0.0;
        saturation = min(saturation + (1.0 - saturation) * glow, 1.0);
        light = min(light + (1.0 - light) * 0.6 * glow, 1.0);

        vec3 rainbow = hsv2rgb(vec3(hue + moved + uShift, saturation, light));
        tex.rgb = mix(own, rainbow, halo) * oTex.a;
    }

    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
