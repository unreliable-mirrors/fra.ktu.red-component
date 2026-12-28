// This is in front of the code of every shader. The colours in textures are multiplied by alpha, so none is ever
// brighter than alpha: that would add light to what lies below.

/**
 * The colour of a pixel without its transparency, for whatever looks at a colour or changes it. What is as bright as alpha is
 * exactly 1, as some graphics cards make a hair less of a number divided by itself, which a threshold would see.
 */
highp vec3 ownColour(highp vec4 tex)
{
    return tex.a > 0.0 ? clamp(max(tex.rgb / tex.a, step(tex.a, tex.rgb)), 0.0, 1.0) : vec3(0.0);
}

/** The same light, with enough alpha for it. For colours that come from elsewhere than their alpha. */
highp vec4 opaqueEnough(highp vec4 tex)
{
    return vec4(tex.rgb, max(tex.a, max(tex.r, max(tex.g, tex.b))));
}

/**
 * How much of what a shader did is seen, for each channel. An app can have it kept in floats for the next shader. So it is cut
 * off here, as 8 bits do it anyway: nothing is below 0 or above 1, or no number at all.
 */
highp vec4 dryWet(highp vec4 dry, highp vec4 wet, highp vec4 amount)
{
    highp vec4 mixed = (1.0 - amount) * dry + amount * wet;
    // Alpha has an amount of its own, so it can become less than the colours that stay.
    highp vec3 light = mix(dry.rgb, min(wet.rgb, wet.a), clamp(amount.rgb, 0.0, 1.0));
    highp float alpha = max(0.0, min(1.0, opaqueEnough(vec4(light, mixed.a)).a));
    // A colour made brighter than white is white. In this order, so is one that is no number.
    return vec4(max(vec3(0.0), min(vec3(alpha), mixed.rgb)), alpha);
}
