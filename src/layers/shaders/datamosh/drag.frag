// Pictures are moved by whole pixels, as they would get more blurred in each step otherwise. What is left over counts in the
// next step, so that slow movement drags as far as it should.
uniform sampler2D uMovement;
uniform sampler2D uEarlierRest;
/** 0 if nothing is known of what moved, or of what was left over. */
uniform int uMoves;
uniform int uHasRest;
uniform highp float uStrength;

vec2 dragAt(ivec2 block, out vec2 rest)
{
    rest = uHasRest == 1 ? unpacked(texelFetch(uEarlierRest, block, 0), REST_PARTS) : vec2(0.0);
    vec2 movement = uMoves == 1 ? unpacked(texelFetch(uMovement, block, 0), MOVEMENT_PARTS) : vec2(0.0);
    if (movement == vec2(0.0)) return vec2(0.0);
    vec2 all = movement * uStrength + rest;
    vec2 whole = floor(all + 0.5);
    rest = all - whole;
    return whole;
}
