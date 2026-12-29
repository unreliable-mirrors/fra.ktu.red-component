// Where each block was in the last step, to a part of a pixel: the best of what was found around it, and from there down the
// slope of the picture.
uniform sampler2D uGuide;
uniform sampler2D uEarlierGuide;
uniform sampler2D uCoarse;

uniform highp float uBlock;
/** How wide and high the part is that is compared, in pixels of the scene. At least as large as the block. */
uniform highp float uWindow;
/** Which of the smaller pictures it is compared in. */
uniform highp float uLevel;
/** How many cells there are. */
uniform highp vec2 uCells;
uniform highp float uThreshold;

const float CELL = 32.0;
/** So many places are compared across, and as many down. */
uniform int uSamples;
const float FOR_DISTANCE = 0.0002;
/** What stands still is never exactly alike in a video. Only what is clearly more alike has moved. */
const float CLEARLY = 0.85;
const float NOISE = 0.0015;
/** Two for each of the pictures, the most blurred one first. */
const float LEVELS = 3.0;
const int TURNS = 6;

vec2 size;
vec2 middle;

/** The place of a sample, in the scene. */
vec2 placeOf(int x, int y, float width)
{
    return middle + ((vec2(x, y) + 0.5) / float(uSamples) - 0.5) * width;
}

/** 0 if it is the same. */
float differenceAt(vec2 away, float least)
{
    float difference = length(away) * FOR_DISTANCE * float(uSamples * uSamples);
    for (int y = 0; y < uSamples && difference < least; y++) {
        for (int x = 0; x < uSamples; x++) {
            vec2 place = placeOf(x, y, uWindow);
            vec4 now = textureLod(uGuide, place / size, uLevel);
            vec4 earlier = textureLod(uEarlierGuide, (place + away) / size, uLevel);
            difference += dot(abs(now - earlier), vec4(1.0));
        }
    }
    return difference;
}

/** How much further it is, from how the picture changes across and down, and what still differs (Lucas and Kanade). */
vec2 wayFrom(vec2 away, float smaller)
{
    float level = uLevel + smaller;
    float pixel = 2.0 * exp2(level);
    float width = uWindow * max(1.0, 1.5 * smaller);
    vec2 across = vec2(pixel, 0.0) / size;
    vec2 down = vec2(0.0, pixel) / size;
    vec3 slopes = vec3(1e-6, 0.0, 1e-6);
    vec2 sum = vec2(0.0);
    for (int y = 0; y < uSamples; y++) {
        for (int x = 0; x < uSamples; x++) {
            vec2 place = placeOf(x, y, width);
            vec2 coord = place / size;
            vec4 right = textureLod(uGuide, coord + across, level);
            vec4 left = textureLod(uGuide, coord - across, level);
            vec4 below = textureLod(uGuide, coord + down, level);
            vec4 above = textureLod(uGuide, coord - down, level);
            vec4 differs = textureLod(uGuide, coord, level) - textureLod(uEarlierGuide, (place + away) / size, level);
            vec4 wide = (right - left) * 0.5 / pixel;
            vec4 high = (below - above) * 0.5 / pixel;
            slopes += vec3(dot(wide, wide), dot(wide, high), dot(high, high));
            sum += vec2(dot(wide, differs), dot(high, differs));
        }
    }
    float divisor = slopes.x * slopes.z - slopes.y * slopes.y;
    // Where nothing changes, or only in one direction, there is no telling.
    if (divisor < 1e-12) return vec2(0.0);
    vec2 way = vec2(slopes.z * sum.x - slopes.y * sum.y, slopes.x * sum.y - slopes.y * sum.x) / divisor;
    return clamp(way, -2.0 * pixel, 2.0 * pixel);
}

void main()
{
    size = vec2(textureSize(uGuide, 0)) * 2.0;
    middle = (floor(gl_FragCoord.xy) + 0.5) * uBlock;

    float still = differenceAt(vec2(0.0), 1e9);
    float least = still;
    vec2 best = vec2(0.0);
    // The four cells whose middles are around the block.
    vec2 cell = floor(middle / CELL - 0.5);
    for (int i = 0; i < 4; i++) {
        vec2 there = clamp(cell + vec2(i & 1, i >> 1), vec2(0.0), uCells - 1.0);
        vec2 away = unpacked(texelFetch(uCoarse, ivec2(there), 0), MOVEMENT_PARTS);
        float difference = differenceAt(away, least);
        if (difference < least) {
            least = difference;
            best = away;
        }
    }
    // From blurred to sharp, each time from where the last one ended: a blurred picture has only one way down, and a sharp one
    // knows the place to a part of a pixel.
    for (int turn = 0; turn < TURNS; turn++) {
        best += wayFrom(best, LEVELS - 1.0 - floor(float(turn) / 2.0));
    }
    bool moves = differenceAt(best, 1e9) < CLEARLY * still - NOISE * float(uSamples * uSamples) && length(best) >= uThreshold;
    finalColor = packed(moves ? best : vec2(0.0), MOVEMENT_PARTS);
}
