in vec2 aPosition;
out vec2 vTextureCoord;

uniform highp vec4 uInputSize;
uniform vec4 uOutputTexture;
/** How much of what it is drawn into is used, from the upper left corner on. */
uniform highp vec2 uUsed;

/** The shaders count the pixels that they draw, so nothing else is needed. */
void main(void)
{
    gl_Position = vec4(aPosition * uUsed / uOutputTexture.xy * 2.0 - 1.0, 0.0, 1.0);
    vTextureCoord = aPosition * uUsed * uInputSize.zw;
}
