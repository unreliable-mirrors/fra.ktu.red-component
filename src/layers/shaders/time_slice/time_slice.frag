#version 300 es
precision highp float;
precision highp int;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
/** The picture of now, as large as the copies. */
uniform sampler2D uNow;
/** The copies lie side by side in these. */
uniform sampler2D uPage0;
uniform sampler2D uPage1;
uniform sampler2D uPage2;
uniform sampler2D uPage3;

// Also in the TypeScript file.
const int MOST_MOMENTS = 31;
/** So many of them are there. The first is the newest. */
uniform int uCount;
/** Where each copy begins on its page, in pixels, which page it is, and how many steps ago it was made. */
uniform vec4 uMoments[MOST_MOMENTS];

uniform vec2 uStart;
uniform vec2 uScene;
uniform vec2 uCopySize;
uniform float uResolution;

/** In steps, at the end where it is the longest. */
uniform float uLength;
/** Where the delay grows to. */
uniform vec2 uDirection;
/** How far in that direction the first pixel is, and 1 divided by how far the last one is from there. */
uniform vec2 uWay;
/** In pixels. Below 1 it is smooth. */
uniform float uSliceSize;
/** How many slices there are after the first. */
uniform float uLastSlice;
/** Where the squares begin that have one brightness each. */
uniform vec2 uCorner;
uniform int uByBrightness;
uniform vec4 uDryWet;

/** Of 255. What differs by less is the same, only rounded differently. */
const float ROUNDING = 2.5 / 255.0;
/** From here on it counts as something else little by little, up to there. */
const float SAME = 0.03;
const float OTHER = 0.12;

/** Where in a copy that is, in its pixels. Nothing beside the copy may be mixed in. */
vec2 insideCopy(vec2 place)
{
    return clamp(place / uScene * uCopySize, vec2(0.5), uCopySize - 0.5);
}

vec4 nowAt(vec2 place)
{
    return textureLod(uNow, insideCopy(place) / uCopySize, 0.0);
}

vec4 copyAt(int i, vec2 place)
{
    vec4 moment = uMoments[i];
    int page = int(moment.z);
    // All pages have the same size.
    vec2 coord = (moment.xy + insideCopy(place)) / vec2(textureSize(uPage0, 0));
    if (page == 0) return textureLod(uPage0, coord, 0.0);
    if (page == 1) return textureLod(uPage1, coord, 0.0);
    if (page == 2) return textureLod(uPage2, coord, 0.0);
    return textureLod(uPage3, coord, 0.0);
}

/** The first moment that is at least so long ago, or `uCount`. */
int momentOf(float delay)
{
    int from = 0;
    int to = uCount;
    for (int i = 0; i < 5; i++) {
        if (from >= to) break;
        int middle = (from + to) / 2;
        if (uMoments[middle].w >= delay) to = middle;
        else from = middle + 1;
    }
    return from;
}

/** From 0 for white to 1 for black. What is transparent counts as black. */
float darkness(vec4 tex)
{
    return clamp(1.0 - dot(tex.rgb, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
}

/** How much of the length it is, from 0 to 1. */
float delayAt(vec2 place)
{
    bool isSmooth = uSliceSize < 1.0;
    if (uByBrightness == 0) {
        float along = dot(place, uDirection) - uWay.x;
        if (isSmooth) return clamp(along * uWay.y, 0.0, 1.0);
        float slice = clamp(floor(along / uSliceSize + 0.001), 0.0, uLastSlice);
        return uLastSlice > 0.0 ? slice / uLastSlice : 0.0;
    }
    // The noise of a camera would become grains of other moments, so it is the average of what is around.
    vec2 around = 1.5 * uScene / uCopySize;
    vec2 middle = place;
    if (!isSmooth) {
        middle = (floor((place - uCorner) / uSliceSize) + 0.5) * uSliceSize + uCorner;
        around = vec2(0.25 * uSliceSize);
    }
    return 0.25 * (
        darkness(nowAt(middle + around * vec2(-1.0, -1.0))) + darkness(nowAt(middle + around * vec2(1.0, -1.0)))
        + darkness(nowAt(middle + around * vec2(-1.0, 1.0))) + darkness(nowAt(middle + around * vec2(1.0, 1.0)))
    );
}

vec4 timeSlice(vec4 now, vec2 place)
{
    float delay = uLength * delayAt(place);
    // Slices with hard edges show one moment each.
    if (uSliceSize >= 1.0) delay = floor(delay + 0.5);
    if (delay <= 0.0 || uCount == 0) return now;

    vec4 smallNow = nowAt(place);
    int older = momentOf(delay);
    vec4 tex;
    if (older == uCount) {
        // Nothing was seen before that.
        tex = copyAt(uCount - 1, place);
    } else {
        tex = copyAt(older, place);
        if (uSliceSize < 1.0) {
            float age = older == 0 ? 0.0 : uMoments[older - 1].w;
            vec4 newer = older == 0 ? smallNow : copyAt(older - 1, place);
            tex = mix(newer, tex, clamp((delay - age) / max(uMoments[older].w - age, 0.0001), 0.0, 1.0));
        }
    }

    // The copies can be smaller than the picture. Where nothing changed, all its details are there.
    vec4 off = abs(tex - smallNow);
    float different = max(max(off.r, off.g), max(off.b, off.a));
    if (different <= ROUNDING) return now;
    tex += (now - smallNow) * (1.0 - smoothstep(SAME, OTHER, different));
    tex.a = clamp(tex.a, 0.0, 1.0);
    return vec4(clamp(tex.rgb, 0.0, tex.a), tex.a);
}

void main()
{
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 tex = timeSlice(oTex, middleOfPixel(vTextureCoord) + uStart);

    //DRY/WET
    finalColor = dryWet(oTex, tex, uDryWet);
}
