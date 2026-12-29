/** What `edge_strength.frag` found. */
uniform sampler2D uTexture;
uniform sampler2D uPicture;
uniform vec4 uEnds;
uniform highp vec4 uInputSize;
uniform vec2 uFrame;
uniform float uThreshold;
/** How far to each side an edge has to be weaker. */
uniform float uDistance;

float strengthAt(vec2 pixel)
{
    return strengthIn(textureLod(uTexture, clamp(pixel, vec2(0.5), uFrame - 0.5) * uInputSize.zw, 0.0));
}

/** The same where the edge goes the same way there, and less where it goes another way. */
float strengthOfSame(vec2 pixel, vec2 across)
{
    vec4 other = texelFetch(uTexture, ivec2(clamp(pixel, vec2(0.0), uFrame - 1.0)), 0);
    return strengthIn(other) * smoothstep(0.5, 0.9, abs(dot(acrossOf(other.b), across)));
}

/**
 * Keeps the pixels that a line goes through: where, which way, how much of the line is seen, and how opaque the picture is there.
 */
void main()
{
    vec2 pixel = gl_FragCoord.xy;
    vec4 stored = texelFetch(uTexture, ivec2(pixel), 0);
    float strength = strengthIn(stored);
    finalColor = vec4(0.0);
    if (strength < 0.4 * uThreshold) {
        return;
    }
    vec2 across = acrossOf(stored.b);
    float before = strengthAt(pixel - across * uDistance);
    float after = strengthAt(pixel + across * uDistance);
    // The top of a parabola through these three. Where it is nearly flat, there is a slow change and no
    // edge, or only a speck on the side of a stronger one.
    float bend = 2.0 * strength - before - after;
    if (bend <= 0.15 * strength) {
        return;
    }
    float offset = 0.5 * uDistance * (after - before) / bend;
    // A little more than half a pixel, as a line that goes between two of them has to belong to one. If it belongs to both, it is
    // the same line twice.
    if (abs(offset) > 0.6) {
        return;
    }
    // A weak edge counts beside a strong one. Both come slowly, or a line would flicker in a video.
    vec2 along = vec2(-across.y, across.x);
    float strongest = strength;
    float beside = 0.0;
    for (int i = 1; i <= 3; i++) {
        vec2 away = along * float(i) * 1.5;
        float most = max(strengthOfSame(pixel + away, across), strengthOfSame(pixel - away, across));
        strongest = max(strongest, most);
        beside = i == 2 ? most : beside;
    }
    // A line goes on to at least one side, and a speck doesn't.
    float seen = smoothstep(0.8, 1.2, strongest / uThreshold) * smoothstep(0.4, 0.6, strength / uThreshold)
        * smoothstep(0.15, 0.35, bend / strength)
        * smoothstep(0.3, 0.6, beside / strength);
    finalColor = vec4(packOffset(offset), stored.b, seen, opaqueBeside(uPicture, uEnds, pixel, across, uDistance));
}
