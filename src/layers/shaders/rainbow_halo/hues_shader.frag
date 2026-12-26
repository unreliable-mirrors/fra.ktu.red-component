in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uInputPixel;
uniform vec4 uInputClamp;
uniform float uBlock;

const float MOST_IN_BLOCK = 16.0;

/** Two numbers from 0 to 1, each in two channels. Averages of the channels are those of the numbers too. */
vec4 inChannels(vec2 numbers)
{
    vec2 shades = numbers * 255.0;
    return vec4(floor(shades) / 255.0, fract(shades)).xzyw;
}

/** The average hue of a block of pixels, multiplied by alpha, and the average alpha. */
void main(){
    vec2 sum = vec2(0.0);
    for (float x = 0.0; x < MOST_IN_BLOCK; x++) {
        if (x >= uBlock) {
            break;
        }
        for (float y = 0.0; y < MOST_IN_BLOCK; y++) {
            if (y >= uBlock) {
                break;
            }
            vec2 place = vTextureCoord + (vec2(x, y) + 0.5 - 0.5 * uBlock) * uInputPixel.zw;
            vec4 tex = texture(uTexture, clamp(place, uInputClamp.xy, uInputClamp.zw));
            sum += vec2(hueOf(ownColour(tex)), 1.0) * tex.a;
        }
    }
    gl_FragColor = inChannels(sum / (uBlock * uBlock));
}
