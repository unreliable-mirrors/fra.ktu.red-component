precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputClamp;
uniform float uRadius;
uniform int uIgnoreAlpha;
uniform vec4 uDryWet;

const float Pi = 6.28318530718;
const float uQuality = 4.0;
const float Directions = 16.0;
const float stepSize = Pi / Directions;
const float qualityStep = 1.0 / uQuality;

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 radius = uRadius * uInputSize.zw;

    vec4 color = oTex;

    for (float d = 0.0; d < Pi; d += stepSize) {
        for (float i = qualityStep; i < 1.001; i += qualityStep) {
            vec2 blurCoord = vTextureCoord + vec2(cos(d), sin(d)) * radius * i;
            // Beyond an edge the picture goes on as it is at that edge, so that no edge fades.
            vec4 sampleTex = texture(uTexture, clamp(blurCoord, uInputClamp.xy, uInputClamp.zw));

            color.rgb += sampleTex.rgb;
            color.a += uIgnoreAlpha == 1 ? 1.0 : sampleTex.a;
        }
    }

    color /= uQuality * Directions + 1.0;
    gl_FragColor = dryWet(oTex, color, uDryWet);
}
