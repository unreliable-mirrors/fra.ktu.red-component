in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uDryWet;

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 tex = vec4((1.0 - ownColour(oTex)) * oTex.a, oTex.a);

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}