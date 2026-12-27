precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

/** At the last level of detail, and at the next one. */
uniform vec2 uWaves;
/** How far it is from the last level to the next one, from 0 to 1. */
uniform float uBetween;
uniform float uShift;
uniform float uCellSize;
uniform vec2 uMiddleCell;
uniform float uStrength;
uniform float uSoftness;
uniform int uMode;
uniform vec4 uColor;

uniform vec4 uDryWet;

const float PI = 3.14159265358979;
/** How far the steep places of the wave are from being endless, as they are in a tangent. */
const float ROUNDNESS = 0.017;
/** How many cells away the picture is taken from. */
const float DISPLACEMENT = 12.0;

/**
 * Like the tangent of `turns` half circles, but where that jumps from endless to minus endless, this turns back. It is worked
 * out here, as graphics cards have sines of their own that differ too much for the thousands of rings counted with it.
 */
float roundedTangent(float turns)
{
    // From -90 to 90 degrees. These are the first terms of the endless sums for a sine and a cosine.
    float a = PI * (turns - floor(turns + 0.5));
    float b = a * a;
    float sine = a * (1.0 + b * (-1.0 / 6.0 + b * (1.0 / 120.0 + b * (-1.0 / 5040.0 + b * (1.0 / 362880.0
        - b / 39916800.0)))));
    float cosine = 1.0 + b * (-0.5 + b * (1.0 / 24.0 + b * (-1.0 / 720.0 + b * (1.0 / 40320.0
        + b * (-1.0 / 3628800.0 + b / 479001600.0)))));
    return sine * cosine / (cosine * cosine + ROUNDNESS);
}

/**
 * Where on its wave a cell is, from 0 to 1. Most waves are narrower than a cell. What is seen of them, the rings and stars,
 * comes from looking at them only once in each cell, so nothing here may smooth them.
 */
float waveAt(vec2 cell, float waves)
{
    return fract(cell.x * roundedTangent(length(cell) * waves));
}

/** How much this pixel is hit, from 0 to 1. */
float hitAt(vec2 pixel)
{
    vec2 cell = floor(pixel / uCellSize) - uMiddleCell + 0.5;
    float wave = waveAt(cell, uWaves.x);
    if (uBetween > 0.0) {
        // With a little more detail hundreds of waves run through a cell far from the middle, which would only flicker. So each
        // cell goes the short way round to where it is on the next level.
        float way = waveAt(cell, uWaves.y) - wave;
        wave += uBetween * (way - floor(way + 0.5));
    }
    wave = fract(wave + uShift);
    float fromTop = abs(2.0 * wave - 1.0);

    // Down to here it is hit, with half of the soft edge beyond that. Where that would be more than there is, it goes a little
    // further, so that as much is hit as with hard edges: nothing at strength 0, and everything at 1.
    float edge = max(uSoftness, 0.004);
    float reach = uStrength;
    if (uStrength < 0.5 * edge) {
        reach = sqrt(2.0 * edge * uStrength) - 0.5 * edge;
    } else if (uStrength > 1.0 - 0.5 * edge) {
        reach = 1.0 + 0.5 * edge - sqrt(2.0 * edge * (1.0 - uStrength));
    }
    return clamp((reach - fromTop) / edge + 0.5, 0.0, 1.0);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixel = pixelAt(vTextureCoord);
    float hit = hitAt(pixel);
    vec4 tex;
    if (uMode == 0) {
        tex = vec4(mix(oTex.rgb, uColor.rgb * oTex.a, hit), oTex.a);
    } else if (uMode == 1) {
        tex = oTex * (1.0 - hit);
    } else {
        // Whole pixels, so that none are blended.
        float away = floor(hit * DISPLACEMENT * uCellSize + 0.5);
        tex = away > 0.0 ? texture(uTexture, coordOf(pixel + vec2(away, 0.0))) : oTex;
    }

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
