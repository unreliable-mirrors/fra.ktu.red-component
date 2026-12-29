// The picture whose movement counts, half as wide and high, in which the movement is looked for.
uniform sampler2D uTexture;
uniform sampler2D uMoving;
/** 1 if that is the picture of another layer. */
uniform int uFromOther;
uniform mat3 uOtherMatrix;
uniform vec3 uOtherTint;

uniform highp vec4 uInputSize;
/** Where in the scene the picture begins. */
uniform highp vec2 uStart;
uniform highp vec2 uScene;

void main()
{
    // Where four pixels meet, so that the graphics card gives their average.
    vec2 place = min(floor(gl_FragCoord.xy) * 2.0 + 1.0, uScene - 0.5);
    vec2 coord = (place - uStart) * uInputSize.zw;
    if (uFromOther == 0) {
        finalColor = textureLod(uTexture, coord, 0.0);
        return;
    }
    vec2 there = (uOtherMatrix * vec3(coord, 1.0)).xy;
    bool isInside = all(greaterThan(there, vec2(0.0))) && all(lessThan(there, vec2(1.0)));
    finalColor = isInside ? textureLod(uMoving, there, 0.0) * vec4(uOtherTint, 1.0) : vec4(0.0);
}
