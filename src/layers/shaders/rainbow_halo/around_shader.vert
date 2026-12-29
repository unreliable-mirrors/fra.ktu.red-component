in vec2 aPosition;
out highp vec2 vTextureCoord;

uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
uniform highp float uBlock;
/** How many blocks a pixel is wide. */
uniform highp float uGrid;
uniform highp vec2 uFirstBlock;

// Also in `rainbow_halo_shader.ts` and `rainbow_halo_shader.frag`. So many pixels more on each side, for a curve through
// four of them.
const float ROOM = 2.0;

/** Draws the picture smaller, into the upper left corner. */
void main(void)
{
    vec2 size = ceil((uOutputFrame.zw - min(uFirstBlock, 0.0)) / (uBlock * uGrid)) + 2.0 * ROOM;
    gl_Position = vec4(aPosition * size / uOutputTexture.xy * 2.0 - 1.0, 0.0, 1.0);
    vTextureCoord = (aPosition * size - ROOM) * uGrid;
}
