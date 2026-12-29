#version 300 es
precision highp float;
precision highp int;
// The picture as large as one of the copies that are kept, with all of the scene.
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec2 uStart;
uniform highp vec2 uScene;
/** How large the copy is, in pixels. */
uniform highp vec2 uCopySize;
uniform highp float uResolution;

const float MOST_PLACES = 4.0;

void main()
{
    vec2 size = uScene / uCopySize;
    vec2 corner = (gl_FragCoord.xy - 0.5) * size;
    vec2 halfPixel = vec2(0.5 / uResolution);
    // The average of all pixels in it, as some would be left out otherwise, and would flicker when something moves.
    vec2 places = clamp(ceil(size * uResolution - 0.001), 1.0, MOST_PLACES);
    vec4 sum = vec4(0.0);
    for (float y = 0.5; y < places.y; y++) {
        for (float x = 0.5; x < places.x; x++) {
            // What is beyond the edges of the scene doesn't belong to it.
            vec2 place = clamp(corner + size * vec2(x, y) / places, halfPixel, uScene - halfPixel);
            sum += textureLod(uTexture, (place - uStart) * uInputSize.zw, 0.0);
        }
    }
    finalColor = sum / (places.x * places.y);
}
