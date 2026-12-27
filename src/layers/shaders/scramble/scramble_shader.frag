in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uRange;
uniform vec4 uDryWet;

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixelCoord = pixelAt(vTextureCoord);
    vec2 newCoords = pixelCoord + randomAt(pixelCoord).xy * uRange - uRange / 2.0;
    vec4 tex = texture(uTexture, coordOf(newCoords));
    
    //DRY/WET
    finalColor = dryWet(oTex, tex, uDryWet);
}