#version 300 es
// Stands before the code of a shader that blurs. Whole numbers and `textureLod` need this version of the language, in which
// the colour of the pixel is `finalColor`.
precision highp float;

uniform sampler2D uTexture;
uniform highp vec4 uInputClamp;

out vec4 finalColor;

const int MOST_SAMPLES = 17;
/** For `blurredAround`. */
const int MOST_AROUND = 5;

/** Close to a normal distribution, but it ends, so that a blur reaches exactly as far as it should. */
float weightAt(int i, float samples)
{
    float t = float(i) / samples;
    float left = max(0.0, 1.0 - t * t);
    return left * left * left;
}

/** Beyond the edges of the picture there is nothing. But what is beyond `last` is as it is there. */
vec4 colourAt(vec2 coord, vec4 last)
{
    coord = clamp(coord, last.xy, last.zw);
    vec2 inside = clamp(coord, uInputClamp.xy, uInputClamp.zw);
    vec2 there = max(1.0 - abs(coord - inside) * uInputPixel.xy, 0.0);
    // With `texture`, the loops below would always run to their end in Windows, however few samples there are.
    return textureLod(uTexture, inside, 0.0) * there.x * there.y;
}

/** In one direction. `away` is from one sample to the next. After `samples` to each side the weights are 0. */
vec4 blurredAlong(vec2 coord, vec2 away, float samples, vec4 last)
{
    vec4 colour = colourAt(coord, last);
    float sum = 1.0;
    // Between two pixels the graphics card mixes them by itself, so one look is enough for both.
    for (int i = 1; i < MOST_SAMPLES; i += 2) {
        float near = weightAt(i, samples);
        float far = weightAt(i + 1, samples);
        float both = near + far;
        if (both <= 0.0) {
            break;
        }
        vec2 to = away * (float(i) + far / both);
        colour += both * (colourAt(coord + to, last) + colourAt(coord - to, last));
        sum += 2.0 * both;
    }
    return colour / sum;
}

/** In all directions at once, for no more than 5 samples to each side: these are 25 looks at most. */
vec4 blurredAround(vec2 coord, float samples, vec4 last)
{
    vec2 across = vec2(uInputPixel.z, 0.0);
    vec4 colour = blurredAlong(coord, across, samples, last);
    float sum = 1.0;
    for (int i = 1; i < MOST_AROUND; i += 2) {
        float near = weightAt(i, samples);
        float far = weightAt(i + 1, samples);
        float both = near + far;
        if (both <= 0.0) {
            break;
        }
        vec2 down = vec2(0.0, uInputPixel.w * (float(i) + far / both));
        colour += both * (blurredAlong(coord + down, across, samples, last) + blurredAlong(coord - down, across, samples, last));
        sum += 2.0 * both;
    }
    return colour / sum;
}

