in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uStrength;
uniform int uNot;
uniform vec4 uDryWet;

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    float noise = randomAt(pixelAt(vTextureCoord)).x;
    vec4 tex = vec4(0.0, 0.0, 0.0, 0.0);
    if(noise < 1.0-uStrength){
        if(uNot == 0){
            tex = oTex;
        }
    }else if(uNot == 1){
        tex = oTex;
    }
    
    //DRY/WET
    finalColor = dryWet(oTex, tex, uDryWet);
}