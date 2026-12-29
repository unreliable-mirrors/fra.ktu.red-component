#version 300 es
precision highp float;
precision highp int;
// The next result: the last one zoomed, turned, moved and fainter, and the picture.
out vec4 finalColor;

uniform sampler2D uTexture;
/** The last result. It is as large as the scene. */
uniform sampler2D uEarlier;
/** 0 if there is none. Then this is the true picture. */
uniform int uKnown;

uniform highp vec2 uStart;
uniform highp float uResolution;

/** Both in pixels of the scene. */
uniform vec2 uCentre;
uniform vec2 uShift;
/** The cosine and the sine of the way back, divided by the zoom. */
uniform vec2 uBack;
/** When it gets much smaller, each pixel is the average of so many pixels in a row, and as many rows. Otherwise 1. */
uniform int uPlaces;
uniform float uAmount;
/** In sixths of the circle, from 0 to 6. */
uniform float uHueShift;
uniform int uFront;
uniform float uThrough;

/** Of 255. By that much more it gets darker in each step, or the rounding of 8 bits would leave ghosts for ever. */
const float LAST_OF_IT = 0.5 / 255.0;
/** So much of the light of the picture is always seen through what is in front. Without it many copies are only a blur. */
const float LEAST_LIGHT = 0.5;

vec4 weights(float t)
{
    return vec4(
        ((-0.5 * t + 1.0) * t - 0.5) * t,
        (1.5 * t - 2.5) * t * t + 1.0,
        ((-1.5 * t + 2.0) * t + 0.5) * t,
        (0.5 * t - 0.5) * t * t
    );
}

/** Nothing is beyond the edges of the scene. */
vec4 earlierPixel(ivec2 pixel)
{
    if (any(lessThan(pixel, ivec2(0))) || any(greaterThanEqual(pixel, textureSize(uEarlier, 0)))) {
        return vec4(0.0);
    }
    return texelFetch(uEarlier, pixel, 0);
}

/**
 * The last result between its pixels, along curves (Catmull-Rom). Along straight lines it would be a little more blurred after
 * each step. None is lighter or darker than the four around it, as that would grow from step to step too.
 */
vec4 earlierAt(vec2 place)
{
    // Whole pixels stay exactly as they are, though places are worked out with small errors.
    place = floor((place - 0.5) * 256.0 + 0.5) / 256.0;
    ivec2 first = ivec2(floor(place));
    vec4 across = weights(place.x - float(first.x));
    vec4 down = weights(place.y - float(first.y));
    vec4 inner[4];
    vec4 sum = vec4(0.0);
    for (int y = 0; y < 4; y++) {
        vec4 row = vec4(0.0);
        for (int x = 0; x < 4; x++) {
            vec4 tex = earlierPixel(first + ivec2(x - 1, y - 1));
            row += tex * across[x];
            if ((x == 1 || x == 2) && (y == 1 || y == 2)) inner[2 * y + x - 3] = tex;
        }
        sum += row * down[y];
    }
    vec4 least = min(min(inner[0], inner[1]), min(inner[2], inner[3]));
    vec4 most = max(max(inner[0], inner[1]), max(inner[2], inner[3]));
    return clamp(sum, least, most);
}

/** Where what is drawn at a place now was in the last result. Both in pixels of the result. */
vec2 placeBefore(vec2 place)
{
    vec2 away = place / uResolution - uShift - uCentre;
    return (uCentre + vec2(uBack.x * away.x + uBack.y * away.y, uBack.x * away.y - uBack.y * away.x)) * uResolution;
}

/** Works for colours that are multiplied by alpha too. The lightest and the darkest part stay as they are. */
vec3 withHueShift(vec3 colour)
{
    float most = max(colour.r, max(colour.g, colour.b));
    float least = min(colour.r, min(colour.g, colour.b));
    float range = most - least;
    if (range <= 0.0 || uHueShift == 0.0) {
        return colour;
    }
    float hue = most == colour.r
        ? (colour.g - colour.b) / range
        : most == colour.g
            ? 2.0 + (colour.b - colour.r) / range
            : 4.0 + (colour.r - colour.g) / range;
    vec3 parts = abs(mod(hue + uHueShift + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0;
    return least + range * clamp(parts, 0.0, 1.0);
}

void main()
{
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    vec4 truth = texelFetch(uTexture, pixel - ivec2(floor(uStart * uResolution + 0.5)), 0);
    if (uKnown == 0) {
        finalColor = truth;
        return;
    }

    vec4 old = vec4(0.0);
    if (uPlaces == 1) {
        old = earlierAt(placeBefore(vec2(pixel) + 0.5));
    } else {
        float places = float(uPlaces);
        for (int i = 0; i < uPlaces * uPlaces; i++) {
            vec2 within = (vec2(i % uPlaces, i / uPlaces) + 0.5) / places;
            old += earlierPixel(ivec2(floor(placeBefore(vec2(pixel) + within))));
        }
        old /= places * places;
    }
    old.rgb = withHueShift(old.rgb);
    old = max(old * uAmount - LAST_OF_IT, 0.0);

    vec4 behind = truth + old * (1.0 - truth.a);
    // The alpha is the same either way.
    vec3 over = uFront == 1
        ? max(old.rgb + truth.rgb * (1.0 - old.a), LEAST_LIGHT * truth.rgb)
        : max(behind.rgb, old.rgb);
    vec4 tex = vec4(mix(behind.rgb, over, uThrough), behind.a);
    finalColor = clamp(vec4(min(tex.rgb, tex.a), tex.a), 0.0, 1.0);
}
