precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uGridSize;
uniform float uCrossSize;
uniform float uLineThickness;
uniform float uVariableCrossSize;
uniform int uNot;
uniform vec4 uDryWet;

/**
 * The middle of the nearest cross. The lines of the crosses begin where a cell does, as those of HLines and VLines, so
 * they cover whole blocks of the ditherings and Pixelate. The ends of a cross reach into the cells beside it.
 */
vec2 middleOfCross(vec2 pixel)
{
    float middle = uLineThickness / 2.0;
    float cell = sizeFrom(uGridSize);
    return floor((pixel - middle) / cell + 0.5) * cell + middle;
}

vec3 rgb2hsv(vec3 c)
{
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c)
{
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    
    vec2 pixelCoord = pixelAt(vTextureCoord);
    vec2 newCoords = middleOfCross(pixelCoord);
    vec4 ntex = texture(uTexture, coordOf(newCoords));
    
    float crossSize = uCrossSize;
    if(uVariableCrossSize == 1.0){
        crossSize = uCrossSize * rgb2hsv(ownColour(ntex)).z;
    }

    vec4 tex = vec4(0.0, 0.0, 0.0, 0.0);
    if((pixelCoord.x >= newCoords.x-crossSize && pixelCoord.x <= newCoords.x+crossSize && pixelCoord.y > newCoords.y-(uLineThickness/2.0) && pixelCoord.y < newCoords.y+(uLineThickness/2.0)) 
    || 
    (pixelCoord.y >= newCoords.y-crossSize && pixelCoord.y <= newCoords.y+crossSize && pixelCoord.x > newCoords.x-(uLineThickness/2.0) && pixelCoord.x < newCoords.x+(uLineThickness/2.0))){
        if(uNot == 0){
            tex = ntex;
        }
    }else if(uNot == 1){
        tex = oTex;
    }
    
    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}