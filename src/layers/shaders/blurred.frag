in vec2 vTextureCoord;

/** From one sample to the next, in the texture that is read. */
uniform vec2 uStep;
/** At 1 it isn't blurred. At 0 it is drawn four times smaller. */
uniform float uSamples;
uniform highp vec4 uLast;

void main() {
    if (uSamples > 0.0) {
        finalColor = blurredAlong(vTextureCoord, uStep, uSamples, uLast);
        return;
    }
    vec2 other = vec2(uStep.x, -uStep.y);
    finalColor = 0.25 * (colourAt(vTextureCoord - uStep, uLast) + colourAt(vTextureCoord + uStep, uLast)
        + colourAt(vTextureCoord - other, uLast) + colourAt(vTextureCoord + other, uLast));
}
