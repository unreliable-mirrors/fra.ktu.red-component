/** The lines, or what the drawing before found. */
uniform sampler2D uTexture;
uniform vec2 uFrame;
/** How many pixels of the picture a cell is wide and high. Each knows one line. */
uniform int uCell;
/** From one cell to the next that is asked. */
uniform int uStep;
/** The first drawing reads the lines themselves. */
uniform int uFirst;
/** How thick a line is where all of it is seen. */
uniform float uThickness;

float nearest = 1e6;

/** `way` is from the first pixel of this cell. */
void compare(ivec2 way, float roughly, float turn)
{
    vec2 offsetAndSeen = roughlyIn(roughly);
    // From the middle of the cell.
    vec2 middle = vec2(way) - 0.5 * float(uCell - 1);
    // Far away, it hardly matters where the line is in its pixel.
    float away = uStep * uCell > 3 ? length(middle) : distanceTo(middle, turn, offsetAndSeen.x);
    away -= 0.5 * uThickness * offsetAndSeen.y;
    if (away < nearest && all(lessThan(abs(way), ivec2(128)))) {
        nearest = away;
        finalColor = vec4(vec2(way + 128) / 255.0, roughly, turn);
    }
}

/** Each cell asks some that are far away, then nearer and nearer ones, which line they know, and keeps the one whose side is nearest. */
void main()
{
    ivec2 cell = ivec2(gl_FragCoord.xy);
    finalColor = vec4(0.0);
    for (int i = 0; i < 9; i++) {
        ivec2 to = (ivec2(i % 3, i / 3) - 1) * uStep;
        ivec2 other = cell + to;
        if (any(lessThan(other, ivec2(0))) || any(greaterThanEqual(other * uCell, ivec2(uFrame)))) {
            continue;
        }
        if (uFirst == 0) {
            vec4 known = texelFetch(uTexture, other, 0);
            ivec2 further = wayIn(known);
            if (further != NOWHERE) {
                compare(to * uCell + further, known.b, known.a);
            }
            continue;
        }
        for (int j = 0; j < uCell * uCell; j++) {
            ivec2 within = ivec2(j % uCell, j / uCell);
            ivec2 pixel = other * uCell + within;
            if (any(greaterThanEqual(pixel, ivec2(uFrame)))) {
                continue;
            }
            vec4 line = texelFetch(uTexture, pixel, 0);
            if (line.b > 0.0) {
                compare(to * uCell + within, packRoughly(offsetIn(line.r), line.b), line.g);
            }
        }
    }
}
