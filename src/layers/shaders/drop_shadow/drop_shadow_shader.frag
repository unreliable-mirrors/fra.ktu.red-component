precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
/** Its alpha is that of the picture, blurred. */
uniform sampler2D uBlurred;
/** From a pixel of the picture to where its shadow comes from, there. */
uniform vec4 uBlurredPlace;
uniform vec4 uColor;
uniform float uStrength;
uniform vec4 uDryWet;

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);

    vec2 coord = (vTextureCoord * uInputSize.xy + uBlurredPlace.xy) * uBlurredPlace.zw;
    float shadow = texture(uBlurred, coord).a * uStrength * uColor.a;
    // It lies behind the picture, and is seen as far as that lets it through.
    vec4 tex = oTex + vec4(uColor.rgb, 1.0) * shadow * (1.0 - oTex.a);

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
