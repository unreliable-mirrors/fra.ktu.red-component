precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

uniform float uPixelSize;

uniform vec4 uDryWet;

vec2 pixelate(vec2 coord, float uPixelSize)
{
	return (floor( coord / vec2(uPixelSize,uPixelSize) ) * vec2(uPixelSize,uPixelSize)) + (uPixelSize / 2.0);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);

    vec2 pixelCoord = pixelAt(vTextureCoord);
    vec2 newCoord = pixelate(pixelCoord, sizeFrom(uPixelSize));
    
    vec4 tex = texture(uTexture, coordOf(newCoord));
    
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}