precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform highp vec4 uInputPixel;
uniform highp vec4 uInputClamp;
/** From one sample to the next, in the texture that is read. */
uniform vec2 uStep;
/** After so many samples to each side the weights are 0. At 1 only the middle one counts. */
uniform float uSamples;

// Also in blurred_alpha.ts.
const int MOST_SAMPLES = 17;

/** Close to a normal distribution, but it ends, so that a blur reaches exactly as far as it should. */
float weightAt(int i)
{
    float t = float(i) / uSamples;
    float left = max(0.0, 1.0 - t * t);
    return left * left * left;
}

/** Beyond the edges of the picture there is nothing. */
float alphaAt(vec2 coord)
{
    vec2 inside = clamp(coord, uInputClamp.xy, uInputClamp.zw);
    vec2 there = max(1.0 - abs(coord - inside) * uInputPixel.xy, 0.0);
    return texture(uTexture, inside).a * there.x * there.y;
}

void main() {
    float alpha = alphaAt(vTextureCoord);
    float sum = 1.0;
    // Between two pixels the graphics card mixes them by itself, so one look is enough for both.
    for (int i = 1; i < MOST_SAMPLES; i += 2) {
        float near = weightAt(i);
        float far = weightAt(i + 1);
        float both = near + far;
        if (both <= 0.0) {
            break;
        }
        vec2 away = uStep * (float(i) + far / both);
        alpha += both * (alphaAt(vTextureCoord + away) + alphaAt(vTextureCoord - away));
        sum += 2.0 * both;
    }
    gl_FragColor = vec4(0.0, 0.0, 0.0, alpha / sum);
}
