in vec2 vTextureCoord;

uniform sampler2D uTexture;
/** The picture, narrower, for the colours. Unless that is needed, `uNarrower` is 1 and it isn't there. */
uniform sampler2D uColours;
uniform float uNarrower;
uniform float uLead;
/** The middles of the first and the last pixel that count, across. */
uniform vec2 uCopied;

/** The time, in pictures of the tape. */
uniform int uMoment;
/** Where each of the slow waves is by then, as an angle. */
uniform vec3 uWaves;
/** The shorter side of the scene, and how high a line of the tape is, in pixels. */
uniform float uShorter;
uniform float uLine;
/** Where the torn band begins and how high it is, in pixels. */
uniform vec2 uBand;
/** In pixels. */
uniform float uBleed;
uniform float uSoftness;
/** From 0 to 1, or more. */
uniform float uWobble;
uniform float uNoise;

uniform vec4 uDryWet;

const vec3 LIGHT = vec3(0.299, 0.587, 0.114);
const int BLEED_LOOKS = 12;
const int SOFT_LOOKS = 8;
/** So much of the smear lies to the left of what it comes from. The rest is to the right. */
const float BEFORE = 0.2;

// Each of these has random numbers of its own: rows that no line has.
const float JUMPS = -1000.0;
const float TEARS = -2000.0;
const float STREAKS = -10000.0;
const float MOTTLES = -30000.0;
const float SNOW = -50000.0;

vec4 at(float x, float y)
{
    return textureLod(uTexture, vec2(clamp(x, uCopied.x, uCopied.y), y) * uInputSize.zw, 0.0);
}

/** Noise along a line that is smooth between its points. */
vec3 along(float x, float row)
{
    float from = floor(x);
    vec3 a = randomAt(vec2(from, row), uMoment);
    vec3 b = randomAt(vec2(from + 1.0, row), uMoment);
    return mix(a, b, smoothstep(0.0, 1.0, x - from));
}

/** How far a line is to the right of where it should be, in pixels. `torn` is how much of the band is there. */
float shiftOf(float line, float torn)
{
    float shift = 0.0;
    float y = line * uLine / uShorter;
    if (uWobble > 0.0) {
        vec3 waves = sin(vec3(4.0, 11.0, 31.0) * y + uWaves);
        shift += 0.012 * dot(waves, vec3(0.55, 0.3, 0.15));
        shift += 0.0024 * (randomAt(vec2(0.0, line), uMoment).x - 0.5);
        // Now and then a few lines jump together.
        vec3 jump = randomAt(vec2(floor(line / 7.0), JUMPS), uMoment / 3);
        shift += jump.x < 0.05 ? 0.03 * (jump.y - 0.5) : 0.0;
        shift *= uWobble;
    }
    if (torn > 0.0) {
        vec3 tear = randomAt(vec2(line, TEARS), uMoment);
        vec3 group = randomAt(vec2(floor(line / 5.0), TEARS - 1.0), uMoment);
        shift += torn * (0.045 * torn + 0.035 * (group.x - 0.5) + 0.05 * (tear.x - 0.5) * tear.y);
    }
    return shift * uShorter;
}

/** Short white streaks, each with a sharp start and an end that fades. */
float streakAt(float x, float line, float share)
{
    float wide = 0.3 * uShorter;
    float cell = floor(x / wide);
    vec3 random = randomAt(vec2(cell, STREAKS - line), uMoment);
    if (random.x >= share) {
        return 0.0;
    }
    float size = mix(0.06, 0.5, random.y * random.y) * wide;
    float start = random.z * (wide - size);
    float after = (x - cell * wide - start) / size;
    return after < 0.0 || after > 1.0 ? 0.0 : (1.0 - after) * (0.6 + 0.4 * random.y);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixel = middleOfPixel(vTextureCoord);
    vec2 place = pixel - uOrigin;
    float line = floor(place.y / uLine);

    // The band is torn most in its middle, and its lower edge is sharper.
    float torn = 0.0;
    if (uBand.y > 0.0) {
        float down = ((line + 0.5) * uLine - uBand.x) / uBand.y;
        torn = smoothstep(0.0, 0.6, down) * (1.0 - smoothstep(0.8, 1.0, down));
    }
    float x = pixel.x - shiftOf(line, torn);

    // The brightness.
    float soft = max(uSoftness, torn * 0.004 * uShorter);
    vec4 tex = at(x, pixel.y);
    if (soft > 0.0) {
        float apart = max(soft / float(SOFT_LOOKS), 0.25);
        float sum = 1.0;
        for (int i = 1; i <= SOFT_LOOKS; i++) {
            float away = float(i) * apart;
            float t = away / (soft + 1.0);
            float weight = max(1.0 - t * t, 0.0);
            weight *= weight;
            tex += weight * (at(x - away, pixel.y) + at(x + away, pixel.y));
            sum += 2.0 * weight;
        }
        tex /= sum;
    }

    // The colours, from what is mostly to the left.
    vec3 color = ownColour(tex);
    vec4 beside = vec4(0.0);
    if (uBleed > 0.0) {
        vec4 smear = vec4(0.0);
        float sum = 0.0;
        for (int i = 0; i < BLEED_LOOKS; i++) {
            float t = (float(i) + 0.5) / float(BLEED_LOOKS) * (1.0 + BEFORE) - BEFORE;
            float weight = t < 0.0 ? 1.0 + t / BEFORE : (1.0 - t) * (1.0 - 0.5 * t);
            float from = x - t * uBleed;
            smear += weight * (uNarrower > 1.0
                ? textureLod(uColours, vec2((from + uLead) / uNarrower, pixel.y) / vec2(textureSize(uColours, 0)), 0.0)
                : at(from, pixel.y));
            sum += weight;
        }
        smear /= sum;
        vec3 smeared = ownColour(smear);
        float known = tex.a > 0.0 ? clamp(4.0 * smear.a / tex.a, 0.0, 1.0) : 0.0;
        color += known * (smeared - dot(smeared, LIGHT) - color + dot(color, LIGHT));
        // Past an edge there is only the colour, without what is grey in it: nothing white or black has a smear.
        if (smear.a > tex.a) {
            vec3 pure = smear.rgb - min(smear.r, min(smear.g, smear.b));
            beside = opaqueEnough(vec4(pure, 0.0)) * (1.0 - tex.a / smear.a);
        }
    }

    // What the tape adds.
    float noise = uNoise + torn;
    if (noise > 0.0) {
        float across = place.x / uLine;
        float grain = along(across / 1.5, line).x + randomAt(vec2(floor(across), line), uMoment).y - 1.0;
        color += 0.14 * noise * grain;
        vec3 mottle = along(across / 16.0, MOTTLES - floor(line / 2.0)) - 0.5;
        color += 0.2 * noise * vec3(mottle.x, -0.3 * (mottle.x + mottle.y), mottle.y);
        float streak = streakAt(place.x, line, 0.012 * uNoise + 0.5 * torn * torn);
        if (torn > 0.0) {
            // Snow, in pieces that are as long as they like.
            float snow = along(across / 9.0, SNOW - line).x * along(across / 2.0, SNOW - line).y;
            color = mix(color, vec3(dot(color, LIGHT)), 0.7 * torn);
            // Dark ones too, as white ones cannot be seen on what is light.
            color *= 1.0 - 0.6 * torn * (1.0 - smoothstep(0.04, 0.12, snow));
            streak = max(streak, torn * smoothstep(0.42, 0.7, snow));
        }
        color = mix(color, vec3(0.95), min(streak, 1.0));
    }

    tex = vec4(clamp(color, 0.0, 1.0) * tex.a, tex.a) + beside;

    //DRY/WET
    finalColor = dryWet(oTex, tex, uDryWet);
}
