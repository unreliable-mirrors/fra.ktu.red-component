in vec2 aPosition;
out vec2 vTextureCoord;

uniform highp vec4 uInputSize;
uniform vec4 uOutputTexture;
/** How far the drawing begins above and to the left of the texture that is read, in pixels of the scene. */
uniform highp vec2 uMargin;

/** Fills all of what it is drawn into, which is never the screen. */
void main(void)
{
    gl_Position = vec4(aPosition * 2.0 - 1.0, 0.0, 1.0);
    vTextureCoord = (aPosition * uOutputTexture.xy - uMargin) * uInputSize.zw;
}
