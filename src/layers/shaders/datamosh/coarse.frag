// Where each cell of 32 x 32 pixels was in the last step, roughly: every place around it is tried in a small picture, and then
// those beside the best one in a picture twice as large.
uniform sampler2D uGuide;
uniform sampler2D uEarlierGuide;

const float CELL = 32.0;
/** Of the small picture, whose pixels stand for 16 x 16 of the scene. */
const int LEVEL = 3;
/** So many pixels are compared across, and as many down. That is more than the cell has. */
const int WINDOW = 4;
/** In pixels of the small picture: up to 96 of the scene in each direction, and 8 more in the larger one. */
const int REACH = 6;
/** So much a place has to be more alike for each pixel that it is further away. */
const float FOR_DISTANCE = 0.0002;

/** 0 if it is the same. Nothing is known of what is outside the scene, so its last pixels go on there. */
float differenceAt(ivec2 away, int level, float least)
{
    ivec2 last = textureSize(uGuide, level) - 1;
    float pixel = float(2 << level);
    ivec2 first = ivec2((floor(gl_FragCoord.xy) + 0.5) * CELL / pixel) - WINDOW / 2;
    float difference = length(vec2(away)) * pixel * FOR_DISTANCE * float(WINDOW * WINDOW);
    for (int y = 0; y < WINDOW && difference < least; y++) {
        for (int x = 0; x < WINDOW; x++) {
            ivec2 here = first + ivec2(x, y);
            vec4 now = texelFetch(uGuide, clamp(here, ivec2(0), last), level);
            vec4 earlier = texelFetch(uEarlierGuide, clamp(here + away, ivec2(0), last), level);
            difference += dot(abs(now - earlier), vec4(1.0));
        }
    }
    return difference;
}

/** The best place around this one. */
ivec2 bestAround(ivec2 middle, int reach, int level)
{
    float least = 1e9;
    ivec2 best = middle;
    for (int y = -reach; y <= reach; y++) {
        for (int x = -reach; x <= reach; x++) {
            ivec2 away = middle + ivec2(x, y);
            float difference = differenceAt(away, level, least);
            if (difference < least) {
                least = difference;
                best = away;
            }
        }
    }
    return best;
}

void main()
{
    ivec2 best = bestAround(ivec2(0), REACH, LEVEL);
    best = bestAround(best * 2, 1, LEVEL - 1);
    finalColor = packed(vec2(best) * float(1 << LEVEL), MOVEMENT_PARTS);
}
