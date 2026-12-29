// This is in front of the shaders that look at the hues around a place. Places are counted in blocks, from the corner of
// the first one.

uniform sampler2D uHues;

uniform float uRadius;
uniform int uArms;
uniform float uTwist;
/** How many places there are in each arm. */
uniform int uSteps;
/** How many places each of them stands for. */
uniform float uMerged;

const float PI = 3.14159265358979;

/** What there is around a place, on average. Only with `TWISTED` is more than `found` worked out. */
struct Around {
    /** The hue, multiplied by alpha, and the alpha. */
    vec2 found;
    /** How far that hue is from `own`, squared, then as it is times the alpha, and the alpha squared. */
    vec3 squares;
    /** The direction in which they are, times how far the hue is from `own`, and times the alpha. */
    mat2 directions;
};

/**
 * Looks from a place in all directions, along the arms. The hues are in the middles of the blocks, and beyond an edge the
 * picture goes on as it is at that edge. With 0 for `own`, what it finds serves for any hue.
 */
Around lookAround(vec2 middle, float own)
{
    // The last block across or down is that whose middle is still in the picture.
    vec2 blocks = ceil((uArea.zw * uInputSize.xy + 0.5 - uFirstBlock) / uBlock - 0.5);
    vec2 toTexture = uInputSize.zw * uHuesScale;
    vec2 first = 0.5 * toTexture;
    vec2 last = (blocks - 0.5) * toTexture;
    vec2 start = middle * toTexture;
    vec2 reach = uRadius / uBlock * toTexture;

    float step = 1.0 / float(uSteps);
    // From one place in an arm to the next, it turns by so much.
    float turn = uTwist * step;
    mat2 turning = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));

    // Added up as they are in their channels, and only then made numbers.
    vec4 sum = vec4(0.0);
    vec3 squares = vec3(0.0);
    mat2 directions = mat2(0.0);
    for (int arm = 0; arm < uArms; arm++) {
        // Each arm has its places a little further out than the last, so that no two of them cross an edge at the same
        // moment, which would show as a step.
        float offset = fract(float(arm) * 0.61803399 + 0.5);
        float away = (0.5 + (offset - 0.5) / uMerged) * step;
        // The first one points up.
        float angle = 2.0 * PI * float(arm) / float(uArms) - 0.5 * PI + uTwist * away;
        vec2 direction = vec2(cos(angle), sin(angle));
#if TWISTED
        for (int i = 0; i < uSteps; i++) {
            vec4 hues = textureLod(uHues, clamp(start + direction * away * reach, first, last), 0.0);
            sum += hues;
            vec2 found = fromChannels(hues);
            found.x -= own * found.y;
            squares += found.xxy * found.xyy;
            directions += outerProduct(direction, found);
            away += step;
            direction = turning * direction;
        }
#else
        vec2 next = direction * reach * step;
        vec2 place = start + direction * away * reach;
        for (int i = 0; i < uSteps; i++) {
            sum += textureLod(uHues, clamp(place, first, last), 0.0);
            place += next;
        }
#endif
    }
    float all = float(uSteps * uArms);
    return Around(fromChannels(sum / all), squares / all, directions / all);
}
