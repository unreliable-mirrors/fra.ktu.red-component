in vec2 vTextureCoord;

uniform sampler2D uTexture;

/** 1 during a flash, and otherwise 0. */
uniform int uFlashing;
uniform int uMode;
uniform vec4 uColor;

uniform vec4 uDryWet;

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 tex = oTex;
    if (uFlashing == 1) {
        if (uMode == 0) {
            tex = vec4(uColor.rgb * oTex.a, oTex.a);
        } else if (uMode == 1) {
            tex = vec4((1.0 - ownColour(oTex)) * oTex.a, oTex.a);
        } else {
            tex = vec4(0.0);
        }
    }

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
