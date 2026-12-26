precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;

uniform float uMatrixSize;
uniform float uLevels;
uniform float uPixelSize;

uniform vec4 uDryWet;

float bayer2(vec2 a)
{
    a = floor(a);
    return fract(a.x / 2.0 + a.y * a.y * 0.75);
}

float bayer4(vec2 a)
{
    return bayer2(0.5 * a) * 0.25 + bayer2(a);
}

float bayer8(vec2 a)
{
    return bayer4(0.5 * a) * 0.25 + bayer2(a);
}

float bayer16(vec2 a)
{
    return bayer8(0.5 * a) * 0.25 + bayer2(a);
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

    float pixelSize = max(uPixelSize, 1.0);

    vec2 pixelCoord = mapCoord(vTextureCoord);
    vec2 blockCoord = (floor(pixelCoord / vec2(pixelSize)) * vec2(pixelSize)) + (pixelSize / 2.0);

    vec4 tex = texture(uTexture, unmapCoord(blockCoord));

    vec2 blockIndex = floor(pixelCoord / vec2(pixelSize));

    float threshold;
    if (uMatrixSize <= 2.0) {
        threshold = bayer2(blockIndex);
    } else if (uMatrixSize <= 4.0) {
        threshold = bayer4(blockIndex);
    } else if (uMatrixSize <= 8.0) {
        threshold = bayer8(blockIndex);
    } else {
        threshold = bayer16(blockIndex);
    }

    float levels = max(uLevels, 2.0);
    float scale = levels - 1.0;

    vec3 colour = ownColour(tex);
    vec3 dithered;
    dithered.r = clamp(floor(colour.r * scale + threshold), 0.0, scale) / scale;
    dithered.g = clamp(floor(colour.g * scale + threshold), 0.0, scale) / scale;
    dithered.b = clamp(floor(colour.b * scale + threshold), 0.0, scale) / scale;

    vec4 dtex = vec4(dithered * tex.a, tex.a);

    //DRY/WET
    gl_FragColor = dryWet(oTex, dtex, uDryWet);
}
