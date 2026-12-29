/** How far a colour is beyond the threshold, or 0 if it doesn't melt. What can hardly be seen never does. */
highp float meltingOf(highp vec4 tex, highp float threshold, int meltDark)
{
    if (tex.a < 0.03) {
        return 0.0;
    }
    // As in Light Split, a strong red or blue is as bright as white.
    highp vec3 colour = ownColour(tex);
    highp float light = max(colour.r, max(colour.g, colour.b));
    return max(meltDark == 1 ? threshold - light : light - threshold, 0.0);
}

/** How far above a place something melts, in pixels, or -1 if nothing does. */
int distanceIn(highp vec4 found)
{
    return found.b > 0.5 ? -1 : int(found.r * 255.0 + 0.5) + 256 * int(found.g * 255.0 + 0.5);
}
