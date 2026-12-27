precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uStrength;
uniform float uThreshold;

uniform vec4 uDryWet;

/** How many pixels an edge is followed to each side. */
const int REACH = 16;

vec4 colourAt(vec2 pixel)
{
    return texture(uTexture, coordOf(pixel));
}

/** The largest difference of a channel. What is transparent has no colour, and differs only by that. */
float contrast(vec4 a, vec4 b)
{
    vec3 colour = a.a > 0.0 && b.a > 0.0 ? abs(ownColour(a) - ownColour(b)) : vec3(0.0);
    return max(abs(a.a - b.a), max(colour.r, max(colour.g, colour.b)));
}

/**
 * A line through the middles of the steps is half a pixel deep at the end of a step, and goes up to its edge halfway along it.
 * This is how much of a pixel is beyond that line, `away` pixels from the end of a step of this length.
 */
float beyondLine(float away, float steps)
{
    float to = min(away + 1.0, 0.5 * steps);
    return max(to - away, 0.0) * (0.5 - 0.5 * (away + to) / steps);
}

/**
 * How much this pixel gets of the one that is at `side` of it: nothing without an edge between them. An edge is followed both
 * ways, up to where it goes on a row further in or further out. Where it does neither it is straight, and stays as it is.
 */
float shareOf(vec2 pixel, vec4 own, vec2 side)
{
    vec4 other = colourAt(pixel + side);
    if (contrast(own, other) <= uThreshold) {
        return 0.0;
    }
    vec2 away = vec2(float(REACH));
    bvec2 goesIn = bvec2(false);
    bvec2 goesOut = bvec2(false);
    /** By one pixel, as in a slanted line. Otherwise it is a corner. */
    bvec2 isStep = bvec2(false);
    for (int end = 0; end < 2; end++) {
        vec2 along = end == 0 ? side.yx : -side.yx;
        for (int i = 1; i <= REACH; i++) {
            vec2 place = pixel + float(i) * along;
            vec4 inner = colourAt(place);
            vec4 outer = colourAt(place + side);
            bool innerIsOther = distance(inner, other) < distance(inner, own);
            bool outerIsOther = distance(outer, other) < distance(outer, own);
            if (innerIsOther || !outerIsOther) {
                away[end] = float(i - 1);
                goesOut[end] = !outerIsOther;
                goesIn[end] = outerIsOther;
                if (goesIn[end]) {
                    vec4 further = colourAt(place - side);
                    isStep[end] = distance(further, own) <= distance(further, other);
                }
                break;
            }
        }
    }
    float steps = away.x + away.y + 1.0;
    float share = 0.0;
    // The corners of a rectangle stay: there the edge goes in at both ends, and by more than a pixel.
    if (goesIn.x && (isStep.x || goesOut.y)) {
        share += beyondLine(away.x, steps);
    }
    if (goesIn.y && (isStep.y || goesOut.x)) {
        share += beyondLine(away.y, steps);
    }
    return share;
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixel = pixelAt(vTextureCoord);

    const vec2 RIGHT = vec2(1.0, 0.0);
    const vec2 DOWN = vec2(0.0, 1.0);
    vec4 shares = vec4(
        shareOf(pixel, oTex, -RIGHT),
        shareOf(pixel, oTex, RIGHT),
        shareOf(pixel, oTex, -DOWN),
        shareOf(pixel, oTex, DOWN)
    );
    // At 45 degrees both directions count. The flatter or steeper an edge is, the less the short sides of its steps do.
    float across = shares.x + shares.y;
    float down = shares.z + shares.w;
    if (across < down) {
        shares.xy *= across / down;
    } else if (down < across) {
        shares.zw *= down / across;
    }
    float all = shares.x + shares.y + shares.z + shares.w;
    shares *= uStrength / max(all, 1.0);

    vec4 tex = oTex;
    if (all > 0.0) {
        tex += shares.x * (colourAt(pixel - RIGHT) - oTex) + shares.y * (colourAt(pixel + RIGHT) - oTex)
            + shares.z * (colourAt(pixel - DOWN) - oTex) + shares.w * (colourAt(pixel + DOWN) - oTex);
    }

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
