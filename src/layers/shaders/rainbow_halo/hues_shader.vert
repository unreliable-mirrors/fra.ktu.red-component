in vec2 aPosition;
out vec2 vTextureCoord;

uniform highp vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
uniform highp float uBlock;
uniform highp vec2 uFirstBlock;

/** Draws the picture that many times smaller, into the upper left corner. */
void main(void)
{
    // The first block can begin a little before the picture.
    vec2 size = uOutputFrame.zw - min(uFirstBlock, 0.0);
    vec2 position = aPosition * size / uBlock + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    gl_Position = vec4(position, 0.0, 1.0);
    vTextureCoord = (aPosition * size + uFirstBlock) * uInputSize.zw;
}
