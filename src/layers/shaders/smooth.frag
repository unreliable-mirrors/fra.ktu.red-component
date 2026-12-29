/**
 * What `Blurred` drew with `within`, smooth between its pixels, however large they are. `place` is where the picture that the
 * shader gets begins in it, in pixels of that picture, and how large one of its own pixels is.
 */
highp vec4 smoothAt(highp sampler2D blurred, highp vec2 coord, highp vec3 place)
{
    highp vec2 size = vec2(textureSize(blurred, 0));
    // A cubic B-spline of 4 x 4 pixels. The graphics card mixes two by two by itself, so four looks are enough.
    highp vec2 pixel = (coord * uInputSize.xy + place.xy) / place.z;
    highp vec2 first = floor(pixel - 0.5) + 0.5;
    highp vec2 after = pixel - first;
    highp vec2 left = 1.0 - after;
    highp vec2 far = after * after * after / 6.0;
    highp vec2 near = (4.0 + after * after * (3.0 * after - 6.0)) / 6.0;
    highp vec2 low = left * left * left / 6.0 + near;
    highp vec2 high = 1.0 - low;
    // `near` is the weight of the pixel at `first`, and `far` that of the last one.
    highp vec4 at = vec4(first - 1.0 + near / low, first + 1.0 + far / high) / size.xyxy;
    return low.y * (low.x * textureLod(blurred, at.xy, 0.0) + high.x * textureLod(blurred, at.zy, 0.0))
        + high.y * (low.x * textureLod(blurred, at.xw, 0.0) + high.x * textureLod(blurred, at.zw, 0.0));
}

