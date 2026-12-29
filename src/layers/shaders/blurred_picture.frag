// For shaders that read what `Blurred` drew with `within`. It stands after `blurring.frag` and `smooth.frag`.

uniform highp sampler2D uBlurred;
/** Where the picture begins in the blurred one, in pixels of the picture, and how large a pixel of the blurred one is. */
uniform highp vec3 uBlurredPlace;
/** A narrow blur has no blurred picture, and is worked out here with so many samples. For a wide one it is 0. */
uniform float uNarrow;
uniform highp vec4 uLast;

highp vec4 blurredAt(highp vec2 coord)
{
    return uNarrow > 0.0 ? blurredAround(coord, uNarrow, uLast) : smoothAt(uBlurred, coord, uBlurredPlace);
}

