in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uNoiseSize;
uniform float uStrength;
uniform float uLineThickness;
uniform int uNegative;
uniform vec4 uDryWet;

vec2 pixelate(vec2 coord, float uNoiseSize, float uLineThickness)
{
	return vec2((floor( coord.x / uNoiseSize ) * uNoiseSize) + (uNoiseSize / 2.0), (floor( coord.y / uLineThickness ) * uLineThickness));
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);

    vec2 pixelCoord = pixelAt(vTextureCoord);
    float line = floor(pixelCoord.y / uLineThickness);
    float rowNoiseSize = randomAt(vec2(0.0, line)).z*uNoiseSize;
    vec2 newCoord = pixelate(pixelCoord, rowNoiseSize, uLineThickness);
    vec3 random = randomAt(vec2(floor(pixelCoord.x / rowNoiseSize), line));
    float factor = random.x;
    float elegible = random.y;
    
    vec4 tex = oTex;
    if(pixelCoord.x >= newCoord.x - (rowNoiseSize * factor) && pixelCoord.x <= newCoord.x + (rowNoiseSize * factor) && 
     pixelCoord.y >= newCoord.y-1.0  && pixelCoord.y < newCoord.y + (uLineThickness)
     && elegible < uStrength){
        if(uNegative == 0){
            tex = texture(uTexture, coordOf(newCoord));
        }else{
            vec4 ntex = texture(uTexture, coordOf(newCoord));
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