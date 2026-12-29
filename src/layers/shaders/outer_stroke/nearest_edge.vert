in vec2 aPosition;

uniform vec4 uOutputTexture;
/** How many cells there are across and down. The texture can be larger. */
uniform highp ivec2 uCells;

void main(void)
{
    gl_Position = vec4(aPosition * vec2(uCells) / uOutputTexture.xy * 2.0 - 1.0, 0.0, 1.0);
}
