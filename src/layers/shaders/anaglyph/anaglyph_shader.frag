precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uPixelSize;
uniform vec4 uDryWet;

void main(){
    vec2 pixelCoord = pixelAt(vTextureCoord);

    vec4 oTex = texture2D(uTexture, vTextureCoord);
    vec4 texR = texture2D(uTexture, coordOf(pixelCoord + vec2(uPixelSize, 0)));
    vec4 texL = texture2D(uTexture, coordOf(pixelCoord - vec2(uPixelSize, 0)));
    // Beside an edge there is colour where the picture itself is transparent.
    vec4 tex = opaqueEnough(vec4(texL.r, texR.g, texR.b, oTex.a));

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}