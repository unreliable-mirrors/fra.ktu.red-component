/** The picture, blurred. */
uniform sampler2D uTexture;
/** Where the picture begins in the blurred one, in pixels of the picture, and how large a pixel of the blurred one is. */
uniform highp vec3 uPlace;
/** So far away it looks to each side. */
uniform float uDistance;
/** What makes the strength the difference between the two sides, however much the picture is blurred. */
uniform float uFactor;

vec4 lookAt(vec2 pixel)
{
    return uPlace.z > 1.0
        ? smoothAt(uTexture, pixel * uInputSize.zw, uPlace)
        : textureLod(uTexture, (pixel + uPlace.xy) * uInputSize.zw, 0.0);
}

/**
 * How much the own colours of two sides differ, and their alpha. Where a side is transparent it has no colour that could differ,
 * so the outline of a shape is as strong whatever its colour is.
 */
vec4 between(vec4 one, vec4 other)
{
    float least = min(one.a, other.a);
    float most = max(one.a, other.a);
    // Of what is almost transparent, 8 bits hold hardly any colour.
    float counts = most > 0.0 ? least / most * smoothstep(0.02, 0.1, least) : 0.0;
    return vec4((ownColour(other) - ownColour(one)) * counts, other.a - one.a);
}

/** Red, green and blue together are as much as alpha. */
float product(vec4 one, vec4 other)
{
    return dot(one, other * vec4(vec3(1.0 / 3.0), 1.0));
}

/** Sobel, with what each colour does counted by itself: red beside a green that is as bright is an edge too (Di Zenzo). */
void main()
{
    vec2 pixel = gl_FragCoord.xy;
    vec4 around[8];
    for (int i = 0; i < 8; i++) {
        float angle = float(i) * 0.25 * PI;
        around[i] = lookAt(pixel + uDistance * vec2(round(cos(angle)), round(sin(angle))));
    }
    vec4 x = between((around[3] + 2.0 * around[4] + around[5]) / 4.0, (around[7] + 2.0 * around[0] + around[1]) / 4.0);
    vec4 y = between((around[5] + 2.0 * around[6] + around[7]) / 4.0, (around[1] + 2.0 * around[2] + around[3]) / 4.0);

    float xx = product(x, x);
    float yy = product(y, y);
    float xy = product(x, y);
    // The direction in which the most changes, and how much that is.
    float turned = length(vec2(xx - yy, 2.0 * xy));
    float strength = sqrt(0.5 * (xx + yy + turned));
    float angle = turned > 0.0 ? 0.5 * atan(2.0 * xy, xx - yy) : 0.0;
    finalColor = packStrength(strength * uFactor, vec2(cos(angle), sin(angle)));
}
