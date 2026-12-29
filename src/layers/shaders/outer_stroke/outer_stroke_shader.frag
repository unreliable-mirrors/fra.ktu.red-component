in vec2 vTextureCoord;

/** What each cell knows of the edge. */
uniform highp sampler2D uNearest;
uniform highp ivec2 uCells;
uniform vec4 uDryWet;

uniform vec4 uStrokeColor;
uniform float uThickness;
uniform float uSoftness;

/** Beside no cell. */
const ivec2 NONE = ivec2(-9);

/** How much of a pixel the stroke covers, so far from the edge, if it began anywhere in the shape. */
float strokeAt(float away)
{
    float fade = uThickness * uSoftness;
    // A hard end is as wide as a pixel.
    float width = max(fade, 1.0);
    float end = uThickness + 0.5 * (width - fade);
    float rest = clamp((end - away) / width, 0.0, 1.0);
    return mix(rest, rest * rest * (3.0 - 2.0 * rest), min(width - 1.0, 1.0));
}

ivec2 cellOf(ivec2 pixel)
{
    return (pixel + uMargin) / uCell;
}

/**
 * The distance to the nearest of all pixels at the edge in the cell of `pixel` and in those around it, if that is less.
 * Direct3D runs loops also where a condition around them is false. So where nothing is wanted, the loops end at once.
 */
float nearestAround(ivec2 from, ivec2 pixel, float nearest, bool isWanted)
{
    ivec2 cell = cellOf(pixel);
    int cells = isWanted ? 9 : 0;
    for (int i = 0; i < cells; i++) {
        // The cell itself is the first.
        ivec2 other = cell + ivec2((i + 1) % 3, (i / 3 + 1) % 3) - 1;
        ivec2 first = other * uCell - uMargin;
        float least = distance(vec2(from), vec2(clamp(from, first, first + uCell - 1))) - 1.0;
        int rows = least < nearest ? uCell : 0;
        for (int y = 0; y < rows; y++) {
            for (int x = 0; x < uCell; x++) {
                ivec2 here = first + ivec2(x, y);
                float away = distance(vec2(from), vec2(here));
                if (away - 1.0 >= nearest) continue;
                float beyond = edgeBeyond(here);
                if (beyond >= 0.0) nearest = min(nearest, away - beyond);
            }
        }
    }
    return nearest;
}

/**
 * The distance to the nearest pixel at the edge that one of the cells around `from` knows, up to `reach` away, if that is less.
 * Those in the cells `not` and `nor` or beside them don't count.
 */
float nearestKnown(ivec2 from, int reach, ivec2 not, ivec2 nor, float nearest, inout ivec2 nearestPixel)
{
    ivec2 cell = cellOf(from);
    for (int y = -reach; y <= reach; y++) {
        for (int x = -reach; x <= reach; x++) {
            ivec2 other = cell + ivec2(x, y);
            if (any(lessThan(other, ivec2(0))) || any(greaterThanEqual(other, uCells))) continue;
            ivec2 pixel;
            float beyond;
            if (!decode(texelFetch(uNearest, other, 0), other, uCell, pixel, beyond)) continue;
            float away = distance(vec2(from), vec2(pixel)) - beyond;
            ivec2 its = cellOf(pixel);
            bool isNew = any(greaterThan(abs(its - not), ivec2(1))) && any(greaterThan(abs(its - nor), ivec2(1)));
            if (away < nearest && isNew) {
                nearest = away;
                nearestPixel = pixel;
            }
        }
    }
    return nearest;
}

/** How far the edge is from a pixel outside the shape. It is only worked out exactly where the stroke ends or fades. */
float distanceToEdge(ivec2 from, bool isInside)
{
    // Most pixels are far from where the stroke ends, and what their own cell knows is enough.
    ivec2 cell = cellOf(from);
    ivec2 pixel;
    float beyond;
    float known = decode(texelFetch(uNearest, cell, 0), cell, uCell, pixel, beyond)
        ? distance(vec2(from), vec2(pixel)) - beyond
        : FAR;
    // A cell knows any pixel of another one, and the nearest can be so much nearer. Its own middle is so far from its corners.
    float most = 1.5 * float(uCell) + 1.0;
    bool isEnough = isInside || strokeAt(known) == 1.0 || (known < FAR && strokeAt(known - 2.0 * most) == 0.0);
    known = nearestKnown(from, isEnough ? -1 : 1, NONE, NONE, known, pixel);

    bool isWanted = !isEnough && known < FAR && strokeAt(known) < 1.0 && strokeAt(known - most) > 0.0;
    float nearest = nearestAround(from, pixel, known, isWanted);
    // Where two edges are almost as near, the cells can know the wrong one. So the next two are looked at too.
    ivec2 first = cellOf(pixel);
    ivec2 last = first;
    int others = isWanted ? 2 : 0;
    for (int i = 0; i < others; i++) {
        ivec2 other = pixel;
        float away = nearestKnown(from, 2, first, last, FAR, other);
        if (away - most >= nearest) break;
        nearest = nearestAround(from, other, nearest, true);
        last = cellOf(other);
    }
    return nearest;
}

/** How much of a pixel the stroke covers, of what isn't in the shape. */
float strokeOutside(float away)
{
    float inShape = clamp(0.5 - away, 0.0, 0.5);
    return max(strokeAt(away) - inShape, 0.0) / (1.0 - inShape);
}

/**
 * The stroke covers what is outside the shape. The edge can go through a pixel, which is partly see-through then: the stroke
 * fills only that part, or a gap would show between the two. What is as see-through all around is so by itself.
 */
vec4 withStroke(vec4 tex, ivec2 pixel)
{
    bool isInside = tex.a >= uAlphaThreshold;
    // With a threshold of 0, what is transparent is in the shape too.
    if (isInside && (tex.a == 1.0 || tex.a == 0.0)) return tex;
    float away = isInside ? 0.5 : distanceToEdge(pixel, isInside);
    float inShape = 0.0;
    float most = tex.a;
    if (tex.a > 0.0 && away < 1.0 + 3.0 * float(uCell)) {
        float least = tex.a;
        for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
                ivec2 beside = pixel + ivec2(x, y);
                float other = alphaOf(beside);
                if (!isInside && other >= uAlphaThreshold) {
                    float beyond = edgeBeyond(beside);
                    if (beyond >= 0.0) away = min(away, length(vec2(x, y)) - beyond);
                }
                most = max(most, other);
                least = min(least, other);
            }
        }
        if (least >= uAlphaThreshold) return tex;
        inShape = most > least ? (tex.a - least) / (most - least) : 0.0;
        if (isInside) {
            // Where alpha changes slowly, the edge is where it passes the threshold.
            float beyond = edgeBeyond(pixel);
            float slowly = beyond < 0.0 ? 1.0 : min(0.5 + beyond, 1.0);
            inShape = mix(slowly, inShape, min(2.0 * (most - least), 1.0));
        } else {
            inShape *= clamp(2.0 - 2.0 * away, 0.0, 1.0);
        }
    }
    vec4 shape = tex.a > 0.0 ? tex * inShape * most / tex.a : vec4(0.0);
    vec4 stroke = vec4(uStrokeColor.rgb, 1.0) * uStrokeColor.a;
    return mix(tex, shape + stroke * (1.0 - inShape), strokeOutside(away));
}

void main()
{
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 tex = uThickness > 0.0 ? withStroke(oTex, ivec2(floor(vTextureCoord * uInputSize.xy))) : oTex;

    //DRY/WET
    finalColor = dryWet(oTex, tex, uDryWet);
}
