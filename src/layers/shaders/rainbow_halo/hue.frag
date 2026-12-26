// This is in front of both shaders of Rainbow Halo.
precision highp float;

/**
 * The hue as a plain number, from 0 for red up to 1 for red again. Greys have none, and count as 0. What is nearly grey
 * comes close to that, as its hue is only noise.
 */
float hueOf(vec3 colour)
{
    float most = max(colour.r, max(colour.g, colour.b));
    float strength = most - min(colour.r, min(colour.g, colour.b));
    if (strength <= 0.0) {
        return 0.0;
    }
    vec3 parts = (colour.gbr - colour.brg) / strength;
    float hue = most == colour.r ? parts.r : most == colour.g ? parts.g + 2.0 : parts.b + 4.0;
    return fract(hue / 6.0) * smoothstep(0.0, 0.08, strength);
}
