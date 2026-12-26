in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec2 uSize;
uniform vec4 uColor;
uniform float uThreshold;
uniform int uNot;
uniform vec4 uDryWet;

void main(){
    vec4 oTex = texture2D(uTexture, vTextureCoord);
    vec4 tex = vec4(0.0, 0.0, 0.0, 0.0);
    vec3 own = ownColour(oTex);
    if(own.r >= uColor.r - uThreshold && own.r <= uColor.r + uThreshold &&
    own.g >= uColor.g - uThreshold && own.g <= uColor.g + uThreshold &&
    own.b >= uColor.b - uThreshold && own.b <= uColor.b + uThreshold ){
        if(uNot == 0){
            tex = vec4(0.0, 0.0, 0.0, 0.0);
        }else{
            tex = vec4(oTex.r, oTex.g, oTex.b, oTex.a);    
        }
    }else{
        if(uNot == 0){
            tex = vec4(oTex.r, oTex.g, oTex.b, oTex.a);    
        }else{
            tex = vec4(0.0, 0.0, 0.0, 0.0);
        }
        
    }

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}