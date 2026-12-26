in vec2 aPosition;
out vec2 vTextureCoord;

uniform highp vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
/** Where the shader draws, and how much, in pixels of its picture. That is all but the room that others need. */
uniform vec4 uDrawn;

vec4 filterVertexPosition( void )
{
    vec2 position = aPosition * uDrawn.zw + uDrawn.xy + uOutputFrame.xy;
    
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord( void )
{
    return (aPosition * uDrawn.zw + uDrawn.xy) * uInputSize.zw;
}

void main(void)
{
    gl_Position = filterVertexPosition();
    vTextureCoord = filterTextureCoord();
}