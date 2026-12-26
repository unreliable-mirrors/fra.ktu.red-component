precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uRange;
uniform float uTime;
uniform vec4 uDryWet;

float PHI = 1.61803398874989484820459;  // Φ = Golden Ratio   

float gold_noise(vec2 xy, float seed){
    return fract(tan(distance(xy*PHI, xy)*seed)*xy.x);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixelCoord = pixelAt(vTextureCoord);
    vec2 newCoords = pixelCoord + vec2((
        gold_noise(pixelCoord, uTime)*uRange-
        uRange / 2.0),(
        gold_noise(pixelCoord, uTime+0.1)*uRange-
        uRange / 2.0));
    vec4 tex = texture2D(uTexture, coordOf(newCoords));
    
    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}