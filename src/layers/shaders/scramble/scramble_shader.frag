precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;

uniform float uRange;
uniform float uTime;
uniform vec4 uDryWet;

float PHI = 1.61803398874989484820459;  // Φ = Golden Ratio   

float gold_noise(vec2 xy, float seed){
    return fract(tan(distance(xy*PHI, xy)*seed)*xy.x);
}

vec2 mapCoord( vec2 coord )
{
    coord *= uInputSize.xy;
    coord += uInputSize.zw;

    return coord;
}

vec2 unmapCoord( vec2 coord )
{
    coord -= uInputSize.zw;
    coord /= uInputSize.xy;

    // What is around the picture in its texture isn't part of it.
    return clamp(coord, uInputClamp.xy, uInputClamp.zw);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixelCoord = mapCoord(vTextureCoord);
    // The middle of the pixel, worked out exactly: the noise turns even the smallest rounding of vTextureCoord into
    // another value, and that is rounded differently when a scene is exported than when it is shown.
    vec2 middle = (floor(vTextureCoord * uInputSize.xy) + 0.5) / uInputSize.xy;
    vec2 newCoords = pixelCoord + vec2((
        gold_noise(middle * vec2(1920,1080), uTime)*uRange-
        uRange / 2.0),(
        gold_noise(middle * vec2(1920,1080), uTime+0.1)*uRange-
        uRange / 2.0));
    vec4 tex = texture2D(uTexture, unmapCoord(newCoords));
    
    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}