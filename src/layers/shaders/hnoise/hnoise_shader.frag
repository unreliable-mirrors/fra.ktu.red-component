in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uNoiseSize;
uniform float uStrength;
uniform float uLineThickness;
uniform int uNegative;
uniform vec4 uDryWet;

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);

    vec2 pixelCoord = pixelAt(vTextureCoord);
    float lineThickness = sizeFrom(uLineThickness);
    float line = floor(pixelCoord.y / lineThickness);
    float rowNoiseSize = randomAt(vec2(0.0, line)).z * sizeFrom(uNoiseSize);
    float piece = floor(pixelCoord.x / rowNoiseSize);
    float middle = (piece + 0.5) * rowNoiseSize;
    vec3 random = randomAt(vec2(piece, line));
    float factor = random.x;
    float elegible = random.y;
    
    vec4 tex = oTex;
    if(abs(pixelCoord.x - middle) <= rowNoiseSize * factor && elegible < uStrength){
        // The pixel in the middle of the first row, and not between two of them, which would mix their colours.
        vec4 ntex = texture(uTexture, coordOf(floor(vec2(middle, line * lineThickness)) + 0.5));
        if(uNegative == 0){
            tex = ntex;
        }else{
            if(oTex.a != 0.0){
                tex = vec4((1.0 - ownColour(ntex)) * ntex.a, ntex.a);
            }else{
                tex = vec4(0.0,0.0,0.0,0.0);
            }
        }
    }
    
    //DRY/WET
    finalColor = dryWet(oTex, tex, uDryWet);
}