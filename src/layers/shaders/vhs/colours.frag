#version 300 es
// Draws the picture narrower, for the colours of a tape: they smear so far that they need not be sharp, and what is as wide
// as several pixels can be read at once. The rows stay as they are.
precision highp float;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
/** So many pixels become one, and how many of these lie before the picture. */
uniform float uNarrower;
uniform float uLead;
/** The middles of the first and the last pixel that count, across. Beyond them these go on. */
uniform vec2 uCopied;

in vec2 vTextureCoord;
out vec4 finalColor;

const int MOST_LOOKS = 32;

void main()
{
    vec2 pixel = floor(vTextureCoord * uInputSize.xy);
    float left = pixel.x * uNarrower - uLead;
    vec4 sum = vec4(0.0);
    // Between two pixels the graphics card mixes them by itself, so one look is enough for both.
    int looks = int(uNarrower) / 2;
    for (int i = 0; i < MOST_LOOKS; i++) {
        if (i >= looks) {
            break;
        }
        float x = clamp(left + 1.0 + 2.0 * float(i), uCopied.x, uCopied.y);
        sum += textureLod(uTexture, vec2(x, pixel.y + 0.5) * uInputSize.zw, 0.0);
    }
    finalColor = sum / float(looks);
}
