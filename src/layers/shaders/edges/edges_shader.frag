in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform highp sampler2D uStrength;
uniform highp sampler2D uLines;
uniform highp sampler2D uNearest;
/** How many pixels a cell of `uNearest` is wide and high. */
uniform int uCell;
uniform float uThreshold;
uniform float uThickness;
uniform vec4 uColor;
uniform int uPictureColors;
/** 0 is transparent, 1 a colour, and 2 the picture. */
uniform int uBackground;
uniform vec4 uBackgroundColor;
uniform int uSoft;
/** The middles of the last pixels of the picture. */
uniform vec4 uEnds;
/** How far to each side the edges were looked for. */
uniform float uDistance;
uniform vec4 uDryWet;

bool isInside(ivec2 pixel)
{
    return all(greaterThanEqual(pixel, ivec2(0))) && all(lessThan(pixel, ivec2(uInputSize.xy)));
}

vec4 pictureAt(vec2 pixel)
{
    return textureLod(uTexture, clamp(pixel, uEnds.xy, uEnds.zw) * uInputSize.zw, 0.0);
}

vec4 besideLine(vec2 middle, vec2 away)
{
    return pictureAt(middle + away) + pictureAt(middle - away);
}

/** How much of the pixel a line covers whose middle is so far away. One that is thinner than a pixel is fainter instead. */
float coveredBy(float away, float thickness)
{
    return clamp(0.5 * max(thickness, 1.0) + 0.5 - away, 0.0, 1.0) * min(thickness, 1.0);
}

void main()
{
    vec4 oTex = texture(uTexture, vTextureCoord);
    ivec2 pixel = ivec2(floor(vTextureCoord * uInputSize.xy));

    /** How much of the pixel is line, how opaque that is, and where the edge is and which way it goes. */
    float covered = 0.0;
    float alpha = 0.0;
    vec2 middle = vec2(pixel) + 0.5;
    vec2 across = vec2(0.0);
    if (uSoft == 1) {
        vec4 edge = texelFetch(uStrength, pixel, 0);
        float strength = strengthIn(edge);
        // From half the threshold on, up to what is four times as strong as the threshold.
        covered = clamp((strength / uThreshold - 0.5) / 3.5, 0.0, 1.0) * min(uThickness, 1.0);
        if (covered > 0.0) {
            across = acrossOf(edge.b);
            alpha = opaqueBeside(uTexture, uEnds, middle, across, uDistance);
        }
    } else if (uThickness > 0.0) {
        for (int i = 0; i < 9; i++) {
            ivec2 cell = pixel / uCell + ivec2(i % 3, i / 3) - 1;
            if (!isInside(cell * uCell)) {
                continue;
            }
            ivec2 further = wayIn(texelFetch(uNearest, cell, 0));
            ivec2 at = cell * uCell + further;
            vec2 way = vec2(at - pixel);
            if (further == NOWHERE || length(way) > 0.5 * uThickness + 3.0) {
                continue;
            }
            vec4 line = texelFetch(uLines, at, 0);
            // A line that is only partly seen is thinner, like one that is drawn with less pressure.
            float covers = coveredBy(distanceTo(way, line.g, offsetIn(line.r)), uThickness * line.b);
            if (covers > covered) {
                covered = covers;
                alpha = line.a;
                middle = vec2(at) + 0.5;
                across = acrossOf(line.g);
            }
        }
    }

    // What the lines lie on is only where the picture is.
    vec4 tex = uBackground == 2 ? oTex : uBackground == 1 ? vec4(uBackgroundColor.rgb, 1.0) * uBackgroundColor.a * oTex.a : vec4(0.0);
    if (covered > 0.0) {
        vec4 line = uColor;
        if (uPictureColors == 1) {
            // Outside a shape there is no colour, so there it is the one that the shape has beside the line.
            // What is nearer counts much more.
            vec4 colour = oTex + 0.02 * besideLine(middle, across * 1.5) + 0.002 * besideLine(middle, across * 3.0)
                + 0.0002 * besideLine(middle, across * uDistance) + 0.00002 * besideLine(middle, across * 2.0 * uDistance);
            line = vec4(ownColour(colour), step(0.000001, colour.a));
        }
        covered *= line.a;
        // The line is as opaque as the picture at the edge. On something half transparent it covers that, and doesn't add to it.
        tex = mix(tex, vec4(line.rgb, 1.0) * max(alpha, tex.a), covered);
    }

    finalColor = dryWet(oTex, tex, uDryWet);
}
