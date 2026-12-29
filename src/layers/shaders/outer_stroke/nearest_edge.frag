/** How far away the cells to look at are. At 0 it looks at the picture, and at -4 at the 4 x 4 smaller cells in each. */
uniform int uStep;
uniform highp ivec2 uCells;

void main()
{
    ivec2 cell = ivec2(gl_FragCoord.xy);
    vec2 middle = vec2(cell * uCell - uMargin) + 0.5 * float(uCell - 1);
    float nearest = FAR;
    finalColor = vec4(0.0);

    if (uStep == 0) {
        for (int y = 0; y < uCell; y++) {
            for (int x = 0; x < uCell; x++) {
                ivec2 pixel = cell * uCell - uMargin + ivec2(x, y);
                float beyond = edgeBeyond(pixel);
                float away = distance(vec2(pixel), middle);
                if (beyond >= 0.0 && away < nearest) {
                    nearest = away;
                    finalColor = encode(ivec2(0), ivec2(x, y), beyond);
                }
            }
        }
        return;
    }

    if (uStep < 0) {
        ivec2 first = cell * uCell - uMargin;
        int parts = -uStep;
        for (int i = 0; i < parts * parts; i++) {
            ivec2 other = cell * parts + ivec2(i % parts, i / parts);
            ivec2 pixel;
            float beyond;
            // Beyond the last one, nothing was drawn, so no cell there knows any.
            if (any(greaterThanEqual(other, textureSize(uTexture, 0)))) continue;
            if (!decode(texelFetch(uTexture, other, 0), other, uCell / parts, pixel, beyond)) continue;
            float away = distance(vec2(pixel), middle);
            if (away < nearest) {
                nearest = away;
                finalColor = encode(ivec2(0), pixel - first, beyond);
            }
        }
        return;
    }

    for (int y = -1; y <= 1; y++) {
        for (int x = -1; x <= 1; x++) {
            ivec2 other = cell + ivec2(x, y) * uStep;
            if (any(lessThan(other, ivec2(0))) || any(greaterThanEqual(other, uCells))) continue;
            vec4 known = texelFetch(uTexture, other, 0);
            ivec2 pixel;
            float beyond;
            if (!decode(known, other, uCell, pixel, beyond)) continue;
            float away = distance(vec2(pixel), middle) - beyond;
            ivec2 cells = ivec2(round(known.xy * 255.0)) - 128 + other - cell;
            if (away < nearest && all(lessThan(abs(cells), ivec2(128)))) {
                nearest = away;
                finalColor = vec4(vec2(cells + 128) / 255.0, known.ba);
            }
        }
    }
}
