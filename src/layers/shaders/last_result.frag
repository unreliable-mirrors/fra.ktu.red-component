#version 300 es
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
/** As large as the scene. */
uniform sampler2D uKept;
uniform highp vec2 uStart;
uniform highp float uResolution;
uniform vec4 uDryWet;

void main()
{
    vec4 oTex = texture(uTexture, vTextureCoord);
    // Beyond the edges of the scene, where a shader after this one may look, its last pixels go on.
    ivec2 pixel = ivec2(floor((middleOfPixel(vTextureCoord) + uStart) * uResolution));
    vec4 tex = texelFetch(uKept, clamp(pixel, ivec2(0), textureSize(uKept, 0) - 1), 0);

    //DRY/WET
    finalColor = dryWet(oTex, tex, uDryWet);
}
