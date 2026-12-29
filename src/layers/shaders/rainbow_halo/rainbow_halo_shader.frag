in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
// What there is around a few places, if that was drawn before.
#if PLACES
uniform highp sampler2D uAround;
/** From one of them to the next, in blocks. */
uniform float uGrid;
#endif
#if PLACES && TWISTED
uniform highp sampler2D uSecond;
uniform highp sampler2D uThird;
#endif

uniform float uTurns;
uniform float uShift;
uniform float uGlow;

uniform vec4 uDryWet;

// Also in the shaders that draw them.
const float ROOM = 2.0;
// The rays of the swirl, once around. Only with a whole number do the last and the first meet without a seam.
const float RAYS = 3.0;
// How far the rays move the hue at most, in rainbows.
const float SWIRL = 0.4;

vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

/** So many pixels away. Beyond an edge the picture goes on as it is at that edge. */
vec4 pictureAt(vec2 away)
{
    return textureLod(uTexture, insideArea(vTextureCoord + away * uInputSize.zw), 0.0);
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

#if PLACES
/** The weights of four pixels in a row, for a curve that runs through those in the middle. `t` is from 0 to 1 between them. */
vec4 curveAt(float t)
{
    return vec4(
        t * (-0.5 + t * (1.0 - 0.5 * t)),
        1.0 + t * t * (-2.5 + 1.5 * t),
        t * (0.5 + t * (2.0 - 1.5 * t)),
        t * t * (-0.5 + 0.5 * t)
    );
}

/** What there is around a place, from what there is around the nearest ones: that changes little from one to the next. */
Around aroundPlace(vec2 middle, float own)
{
    vec2 place = middle / uGrid + ROOM - 0.5;
    ivec2 before = ivec2(floor(place));
    vec4 across = curveAt(fract(place.x));
    vec4 down = curveAt(fract(place.y));
    vec4 first = vec4(0.0);
#if TWISTED
    vec4 second = vec4(0.0);
    vec4 third = vec4(0.0);
#endif
    for (int y = 0; y < 4; y++) {
        for (int x = 0; x < 4; x++) {
            ivec2 pixel = before + ivec2(x, y) - 1;
            float weight = across[x] * down[y];
            first += weight * texelFetch(uAround, pixel, 0);
#if TWISTED
            second += weight * texelFetch(uSecond, pixel, 0);
            third += weight * texelFetch(uThird, pixel, 0);
#endif
        }
    }
#if TWISTED
    // Only now is it known from which hue the others are how far.
    vec3 squares = vec3(first.zw, third.x);
    mat2 directions = mat2(second.xy, second.zw);
    squares.x = dot(squares, vec3(1.0, -2.0 * own, own * own));
    directions[0] -= own * directions[1];
    return Around(first.xy, squares, directions);
#else
    return Around(fromChannels(first), vec3(0.0), mat2(0.0));
#endif
}
#else
Around aroundPlace(vec2 middle, float own)
{
    return lookAround(middle, own);
}
#endif

/**
 * The average of the hues around a pixel, or its own where there are none. What is transparent has none. `swirl` is how
 * far the twist moves the rainbow there, from -1 to 1.
 */
float hueAround(float own, out float swirl)
{
    swirl = 0.0;
    Around what = aroundPlace((vTextureCoord * uInputSize.xy - uFirstBlock) / uBlock, own);
    if (what.found.y <= 0.0) {
        return own;
    }
    float around = clamp(what.found.x / what.found.y, 0.0, 1.0);
#if TWISTED
    float all = abs(around - own) * what.found.y;
    if (all > 0.0) {
        // How much of what is around has another hue: half of it beside an edge, and nothing where the halo ends. It
        // tells how far the edge is, whatever the two hues are.
        vec2 others = what.directions[0];
        float near = min(all * all / max(what.squares.x, 1e-9), 1.0);
        // In the middle of a spot the others are on all sides, and there is no direction to follow.
        float clear = smoothstep(0.1, 0.5, length(others) / all);
        float ray = clear > 0.0 ? RAYS * atan(others.y, others.x) : 0.0;
        // The nearer the edge, the further the rays are turned.
        swirl = clear * sin(ray - RAYS * uTwist * near);
    }
#endif
    return around;
}

void main(){
    vec4 oTex = textureLod(uTexture, vTextureCoord, 0.0);
    vec4 tex = oTex;

    if (oTex.a > 0.0 && uDryWet != vec4(0.0)) {
        vec3 own = ownColour(oTex);
        float hue = hueOf(calmColour(oTex));
        // Going from one hue to another as plain numbers runs through all those between: that is the rainbow.
        float swirl;
        float moved = (hueAround(hue, swirl) - hue) * uTurns;

        // Where the hue isn't moved, the colour stays as it is. From there the rainbow fades in.
        float halo = smoothstep(0.0, 0.06, abs(moved));
        float glow = max(uGlow, 0.0) * smoothstep(0.0, 0.4, abs(moved));

        float light = max(own.r, max(own.g, own.b));
        float saturation = light > 0.0 ? 1.0 - min(own.r, min(own.g, own.b)) / light : 0.0;
        saturation = min(saturation + (1.0 - saturation) * glow, 1.0);
        light = min(light + (1.0 - light) * 0.6 * glow, 1.0);

        // A small twist moves the rainbow little, and a larger one winds it up further.
        swirl *= SWIRL * (1.0 - exp(-abs(uTwist))) * smoothstep(0.0, 0.3, abs(moved));

        vec3 rainbow = hsv2rgb(vec3(hue + moved + swirl + uShift, saturation, light));
        tex.rgb = mix(own, rainbow, halo) * oTex.a;
    }

    finalColor = dryWet(oTex, tex, uDryWet);
}
