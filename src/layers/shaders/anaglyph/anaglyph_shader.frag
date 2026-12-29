precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uPixelSize;
/** The middles of the first and the last pixel that the copies come from, across. */
uniform vec2 uCopied;
uniform vec4 uDryWet;

/** What is so many pixels to the right. */
vec4 beside(float distance) {
    vec2 coord = middleOfPixel(vTextureCoord) + vec2(distance, 0.0);
    return texture(uTexture, vec2(clamp(coord.x, uCopied.x, uCopied.y), coord.y) * uInputSize.zw);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 red = beside(-uPixelSize);
    vec4 cyan = beside(uPixelSize);
    // It is there wherever one of the copies is. Alpha is that of the more opaque one, so half transparent stays half.
    vec4 tex = vec4(red.r, cyan.gb, max(red.a, cyan.a));

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
