// For shaders that read what `Blurred` drew with `within`. It stands after `blurring.frag`.

uniform highp sampler2D uBlurred;
/** Where the picture begins in the blurred one, in pixels of the picture, and how large a pixel of the blurred one is. */
uniform highp vec3 uBlurredPlace;
/** How many of its pixels the texture of the blurred one has. */
uniform highp vec2 uBlurredSize;
/** A narrow blur has no blurred picture, and is worked out here with so many samples. For a wide one it is 0. */
uniform float uNarrow;
uniform highp vec4 uLast;

/** Smooth between the pixels of the blurred picture, however large they are. */
highp vec4 blurredAt(highp vec2 coord)
{
    if (uNarrow > 0.0) {
        return blurredAround(coord, uNarrow, uLast);
    }
    // A cubic B-spline of 4 x 4 pixels. The graphics card mixes two by two by itself, so four looks are enough.
    highp vec2 pixel = (coord * uInputSize.xy + uBlurredPlace.xy) / uBlurredPlace.z;
    highp vec2 first = floor(pixel - 0.5) + 0.5;
    highp vec2 after = pixel - first;
    highp vec2 left = 1.0 - after;
    highp vec2 far = after * after * after / 6.0;
    highp vec2 near = (4.0 + after * after * (3.0 * after - 6.0)) / 6.0;
    highp vec2 low = left * left * left / 6.0 + near;
    highp vec2 high = 1.0 - low;
    // `near` is the weight of the pixel at `first`, and `far` that of the last one.
    highp vec4 at = vec4(first - 1.0 + near / low, first + 1.0 + far / high) / uBlurredSize.xyxy;
    return low.y * (low.x * textureLod(uBlurred, at.xy, 0.0) + high.x * textureLod(uBlurred, at.zy, 0.0))
        + high.y * (low.x * textureLod(uBlurred, at.xw, 0.0) + high.x * textureLod(uBlurred, at.zw, 0.0));
}

