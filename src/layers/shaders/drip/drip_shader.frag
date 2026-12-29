in vec2 vTextureCoord;

uniform sampler2D uTexture;
/** How far above each place something melts, turned so that the drips run down. */
uniform highp sampler2D uFound;
/** Where that begins, counted from where grids begin, across the drips and along them. */
uniform vec2 uStart;
uniform vec2 uFrame;
uniform vec2 uDirection;
uniform float uThreshold;
uniform int uMeltDark;
uniform float uLength;
uniform float uColumnWidth;
uniform float uUnevenness;
uniform vec4 uDryWet;

const float NONE = 1e6;
/** How far into what melts its colour is looked for, as its edge is hardly brighter than the threshold. */
const int LOOKS = 6;

/** How far above a place something melts. */
float foundAbove(vec2 place)
{
    ivec2 cell = ivec2(floor(place - uStart));
    if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, textureSize(uFound, 0)))) {
        return NONE;
    }
    int distance = distanceIn(texelFetch(uFound, cell, 0));
    return distance < 0 ? NONE : float(distance);
}

vec4 pictureAt(vec2 place)
{
    vec2 pixel = uOrigin + place.x * vec2(uDirection.y, -uDirection.x) + place.y * uDirection;
    if (any(lessThan(pixel, vec2(0.0))) || any(greaterThanEqual(pixel, uFrame))) {
        return vec4(0.0);
    }
    return textureLod(uTexture, pixel * uInputSize.zw, 0.0);
}

/** What melts at a place, and above it, on average. The strongest counts most. */
vec4 colourFrom(vec2 source, float centre)
{
    // This one always melts, so there is always a colour.
    vec4 colour = pictureAt(vec2(centre, source.y)) * 0.0001;
    float sum = 0.0001;
    float further = max(1.0, uColumnWidth / 8.0);
    for (int i = 0; i < LOOKS; i++) {
        vec4 tex = pictureAt(source - vec2(0.0, float(i * (i + 1) / 2) * further));
        float melting = meltingOf(tex, uThreshold, uMeltDark);
        float weight = tex.a * melting * (melting + 0.05);
        colour += tex * weight;
        sum += weight;
    }
    return colour / sum;
}

/** Half the width of a drip: thin at half its length, and heavy at its end. Short ones, and those without a shape, are as wide everywhere. */
float halfWidthAt(float down, float len, float tip, float soft)
{
    return tip * (1.0 - 0.35 * soft * sin(3.14159 * min(down / len, 1.0)) * smoothstep(1.0, 4.0, len / uColumnWidth));
}

/** How far a place is outside a drip, in pixels: `away` from its middle and `down` from its start. */
float outside(float away, float down, float halfWidth, float len, float tip, float soft)
{
    float straight = max(away - halfWidth, down - len);
    float below = down - (len - tip);
    float round = below > 0.0 ? length(vec2(away, below)) - tip : away - halfWidth;
    return mix(straight, round, soft);
}

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixel = pixelAt(vTextureCoord);
    vec2 place = vec2(dot(pixel, vec2(uDirection.y, -uDirection.x)), dot(pixel, uDirection));

    float own = uLength > 0.0 ? foundAbove(place) : 0.0;
    float covered = 0.0;
    float down = 0.0;
    float centre = place.x;
    // What melts itself stays as it is.
    // But its last pixel is hardly brighter than the threshold, or partly what lies below, and would show as a line.
    bool last = own == 0.0 && uLength > 0.0 && foundAbove(place + vec2(0.0, 2.0)) > 0.0;
    if (own > 0.0 || last) {
        float width = uColumnWidth;
        float column = floor(place.x / width);
        // A curtain has straight columns, and so have threads that are too thin for a shape.
        float soft = min(uUnevenness * 2.5, 1.0) * smoothstep(1.0, 5.0, width);
        if (soft > 0.0 && !last) {
            // When the drips are slanted, the edge above has steps. The middle one of three neighbours leaves out single ones.
            float left = foundAbove(place - vec2(1.0, 0.0));
            float right = foundAbove(place + vec2(1.0, 0.0));
            float between = max(min(left, right), min(max(left, right), own));
            own = between > 0.0 ? between : own;
        }
        for (int i = -1; i <= 1; i++) {
            vec3 random = randomAt(vec2(column + float(i), 0.0));
            float len = uLength * mix(1.0, 0.06 + 0.94 * random.x * random.x, uUnevenness);
            float middle = (column + float(i) + 0.5 + (random.y - 0.5) * 0.7 * soft) * width;
            // They overlap a little, so that a curtain has no gaps.
            float full = 0.5 * width + 0.6;
            float tip = mix(full, 0.5 * width * (0.45 + 0.4 * random.z), soft);
            float fromMiddle = foundAbove(vec2(middle, place.y));
            // If nothing melts above its middle, it hangs more to the left or to the right.
            for (int side = -1; side <= 1; side += 2) {
                if (soft > 0.0 && fromMiddle > len) {
                    float other = middle + float(side) * 0.3 * width;
                    float fromOther = foundAbove(vec2(other, place.y));
                    // Not where its middle just ended a little higher, or a second end would hang below it.
                    if (fromOther <= len && fromMiddle > fromOther + 4.0 * width) {
                        fromMiddle = fromOther;
                        middle = other;
                    }
                }
            }
            float away = abs(place.x - middle);

            // The drip hangs from what melts above its middle.
            float hanging = 0.0;
            if (soft > 0.0 && fromMiddle > 0.0 && fromMiddle < len + 1.0) {
                float halfWidth = halfWidthAt(fromMiddle, len, tip, soft) * smoothstep(0.0, 0.8 * width, fromMiddle);
                hanging = min(soft * 4.0, 1.0)
                    * clamp(0.5 - outside(away, fromMiddle, halfWidth, len, min(tip, len), soft), 0.0, 1.0);
            }

            // Where it begins it is as wide as what melts, and joins the next one.
            float shoulder = 0.0;
            float reach = mix(len, min(len, 1.4 * width), soft);
            if (own < reach + 1.0) {
                float narrowing = 1.0 - min(own / min(1.4 * width, len), 1.0);
                float halfWidth = mix(halfWidthAt(own, len, tip, soft), full, narrowing * narrowing);
                float end = min(halfWidthAt(reach, len, tip, soft), reach);
                shoulder = clamp(0.5 - outside(away, own, halfWidth, reach, end, soft), 0.0, 1.0);
            }

            float from = hanging >= shoulder ? fromMiddle : own;
            float t = clamp(from / len, 0.0, 1.0);
            float strength = max(hanging, shoulder) * (1.0 - 0.6 * t * t);
            if (strength > covered) {
                covered = strength;
                down = from;
                centre = middle;
            }
        }
    }

    vec4 tex = oTex;
    if (covered > 0.0) {
        float across = mix(place.x, centre, 0.7 * min(uUnevenness * 2.5, 1.0) * smoothstep(0.0, 1.5 * uColumnWidth, down));
        // On the same row, whatever the angle, as what was found is.
        vec4 drip = colourFrom(vec2(across, place.y - down), down == own ? place.x : centre);
        if (last && meltingOf(drip, uThreshold, uMeltDark) < meltingOf(oTex, uThreshold, uMeltDark)) {
            covered = 0.0;
        }
        // A half transparent drip covers as much of what is as transparent, and not all of what isn't.
        float alpha = max(drip.a, oTex.a);
        float covers = covered * drip.a / alpha;
        tex = mix(oTex, vec4(ownColour(drip), 1.0) * alpha, covers);
        if (oTex.a < drip.a) {
            tex = mix(oTex, drip, covered);
        }
    }

    finalColor = dryWet(oTex, tex, uDryWet);
}
