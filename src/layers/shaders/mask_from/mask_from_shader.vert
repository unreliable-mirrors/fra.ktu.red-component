in vec2 aPosition;

out vec2 vTextureCoord;
out vec2 vMaskCoord;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
/** Where the shader draws, as in defaultFilter.vert. */
uniform vec4 uDrawn;
uniform mat3 uMaskMatrix;

vec4 filterVertexPosition(  vec2 aPosition )
{
    vec2 position = aPosition * uDrawn.zw + uDrawn.xy + uOutputFrame.xy;
       
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;

    return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord(  vec2 aPosition )
{
    return (aPosition * uDrawn.zw + uDrawn.xy) * uInputSize.zw;
}

vec2 getColourCoord( mat3 colourMatrix, vec2 aPosition )
{
    return  ( colourMatrix * vec3( filterTextureCoord(aPosition), 1.0)  ).xy;
}   

void main(void)
{
    gl_Position = filterVertexPosition(aPosition);
    vTextureCoord = filterTextureCoord(aPosition);
    vMaskCoord = getColourCoord(uMaskMatrix, aPosition);
}