precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;

uniform float uPixelSize;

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

vec2 pixelate(vec2 coord, float uPixelSize)
{
	return (floor( coord / vec2(uPixelSize,uPixelSize) ) * vec2(uPixelSize,uPixelSize)) + (uPixelSize / 2.0);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);

    vec2 pixelCoord = mapCoord(vTextureCoord);
    vec2 newCoord = pixelate(pixelCoord, uPixelSize);
    
    vec2 coord = vTextureCoord;
    coord = unmapCoord(newCoord);
    
    vec4 tex = texture(uTexture, coord);
    
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}