precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uDistance;
uniform float uThickness;
uniform vec4 uDryWet;

void main(){
    float place = pixelAt(vTextureCoord).y;
    // Each line begins where its cell does, as the blocks of the ditherings and Pixelate do.
    float cell = sizeFrom(uDistance);
    float inCell = place - floor(place / cell) * cell;
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 tex = vec4(0.0, 0.0, 0.0, 0.0);
    if(inCell < uThickness){
        tex = vec4(oTex.r, oTex.g, oTex.b, oTex.a);
    }
    
    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}