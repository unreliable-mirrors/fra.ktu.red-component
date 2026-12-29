#version 300 es
// Finds out for each place how far above it something melts, in a picture that is turned so that the drips run down in it.
// The first drawing looks at the picture itself, a few pixels far. Each one after it looks at the one before, in larger steps,
// so that a long drip takes hardly longer than a short one.
precision highp float;
precision highp int;

/** The picture, or what the drawing before found. */
uniform sampler2D uTexture;
uniform vec4 uInputSize;
/** Where the drips run to. They are counted from left to right if that is down. */
uniform vec2 uDirection;
/** The place of the first pixel of this drawing, counted from `uOrigin`, across the drips and along them. */
uniform vec2 uStart;
uniform vec2 uOrigin;
/** How large the picture is. What is beyond that in its texture doesn't belong to it. */
uniform vec2 uFrame;
uniform float uThreshold;
uniform int uMeltDark;
uniform int uThin;
/** So far beside the picture the drips are still worked out. */
uniform float uBeside;
/** From one look to the next. At 0 it looks at the picture. */
uniform int uStep;
uniform int uLooks;

out vec4 finalColor;

const int MOST_LOOKS = 8;

/** The side to the right of a place, if the drips run down. */
vec2 across()
{
    return vec2(uDirection.y, -uDirection.x);
}

/** Where a place is in the picture. */
vec2 pixelOf(vec2 place)
{
    return uOrigin + place.x * across() + place.y * uDirection;
}

bool isMelting(vec2 pixel)
{
    if (any(lessThan(pixel, vec2(0.0))) || any(greaterThanEqual(pixel, uFrame))) {
        return false;
    }
    return meltingOf(textureLod(uTexture, pixel * uInputSize.zw, 0.0), uThreshold, uMeltDark) > 0.0;
}

/** For drips that have a shape, something has to be three pixels wide, or each speck would leave a line. */
bool melts(vec2 place)
{
    vec2 pixel = pixelOf(place);
    if (!isMelting(pixel)) {
        return false;
    }
    if (uThin == 1) {
        return true;
    }
    vec2 side = across();
    bool right = isMelting(pixel + side);
    bool left = isMelting(pixel - side);
    return (right && left) || (right && isMelting(pixel + 2.0 * side)) || (left && isMelting(pixel - 2.0 * side));
}

void main() {
    // When the drips are slanted, much of this drawing lies beside the picture. Only what is near it is ever asked for.
    vec2 pixel = pixelOf(uStart + gl_FragCoord.xy);
    if (any(lessThan(pixel, vec2(-uBeside))) || any(greaterThan(pixel, uFrame + uBeside))) {
        finalColor = vec4(1.0);
        return;
    }
    ivec2 here = ivec2(gl_FragCoord.xy);
    int found = -1;
    for (int i = 0; i < MOST_LOOKS; i++) {
        if (i >= uLooks) {
            break;
        }
        if (uStep == 0) {
            if (melts(uStart + gl_FragCoord.xy - vec2(0.0, i))) {
                found = i;
                break;
            }
        } else {
            int row = here.y - i * uStep;
            if (row < 0) {
                break;
            }
            int distance = distanceIn(texelFetch(uTexture, ivec2(here.x, row), 0));
            if (distance >= 0) {
                found = i * uStep + distance;
                break;
            }
        }
    }
    // Two channels, as one holds only up to 255.
    finalColor = found < 0 ? vec4(1.0) : vec4(float(found & 255) / 255.0, float(found >> 8) / 255.0, 0.0, 1.0);
}
