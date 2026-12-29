in vec2 vTextureCoord;

/** The picture, blurred a lot, which the lines bend with, and a little, which they swell with. */
uniform sampler2D uShapes;
uniform vec3 uShapesPlace;
uniform sampler2D uFine;
uniform vec3 uFinePlace;

uniform vec2 uMiddle;
/** One step across the lines of the first set, and of the second one, counted in lines. */
uniform vec4 uAcross;
/** How many lines further a place is in white than in black. */
uniform float uBend;
uniform float uContrast;
uniform float uCrossThreshold;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform int uPictureColors;
uniform int uTransparent;

uniform vec4 uDryWet;

/** So much of the darkness beyond the threshold goes to the second set. Both together cover as much as it is dark. */
const float ACROSS = 0.45;

/** What is transparent counts for nothing. */
float lightOf(vec4 colour)
{
    return colour.a > 0.0 ? clamp(dot(colour.rgb, vec3(0.299, 0.587, 0.114)) / colour.a, 0.0, 1.0) : 0.5;
}

/** How many lines away from its place a line is. */
float bendAt(vec2 pixel)
{
    return uBend * (lightOf(smoothAt(uShapes, pixel * uInputSize.zw, uShapesPlace)) - 0.5);
}

/** How much of the picture the lines cover here: nothing in white and everything in black. */
float inkFor(float dark)
{
    if (dark < 0.002) {
        return 0.0;
    }
    if (dark > 0.998) {
        return 1.0;
    }
    float covered = pow(dark, uContrast);
    return covered / (covered + pow(1.0 - dark, uContrast));
}

/** All the ink from the middle of line 0 up to here, if each line is as wide as this part of the way to the next one. */
float inkUpTo(float line, float width)
{
    float nearest = floor(line + 0.5);
    return nearest * width + clamp(line - nearest, -0.5 * width, 0.5 * width);
}

/**
 * How much of this pixel the lines cover, exactly. So their edges are smooth, a line thinner than a pixel is paler, and where
 * several fit into a pixel there is an even grey instead of a pattern.
 */
float linesAt(float line, float perPixel, float width)
{
    line -= floor(line);
    perPixel = max(perPixel, 0.0005);
    return clamp((inkUpTo(line + 0.5 * perPixel, width) - inkUpTo(line - 0.5 * perPixel, width)) / perPixel, 0.0, 1.0);
}

/**
 * A colour as ink. White paper shows between the lines, so with the colour itself the picture would become pale. This is halfway to
 * the ink that would give the colour back together with the paper.
 */
vec3 deepened(vec3 colour)
{
    float light = dot(colour, vec3(0.299, 0.587, 0.114));
    vec3 exact = light < 0.998 ? clamp((colour - light) / (1.0 - light), 0.0, 1.0) : colour;
    return mix(colour, exact, 0.5);
}

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 tex = vec4(0.0);

    if (oTex.a > 0.0) {
        vec2 pixel = middleOfPixel(vTextureCoord);
        vec4 fine = textureLod(uFine, (pixel + uFinePlace.xy) / uFinePlace.z / vec2(textureSize(uFine, 0)), 0.0);
        float ink = inkFor(1.0 - lightOf(fine));

        // How the lines bend, and how fast that changes from pixel to pixel.
        float bend = 0.0;
        vec2 change = vec2(0.0);
        if (uBend != 0.0) {
            bend = bendAt(pixel);
            change = vec2(bendAt(pixel + vec2(1.0, 0.0)), bendAt(pixel + vec2(0.0, 1.0))) - bend;
        }

        vec2 place = pixel - uMiddle;
        float across = uCrossThreshold < 1.0
            ? ACROSS * max(ink - uCrossThreshold, 0.0) / (1.0 - uCrossThreshold)
            : 0.0;
        float along = 1.0 - (1.0 - ink) / (1.0 - across);
        float covered = linesAt(dot(place, uAcross.xy) + bend, length(uAcross.xy + change), along);
        if (across > 0.0) {
            covered = 1.0 - (1.0 - covered)
                * (1.0 - linesAt(dot(place, uAcross.zw) + bend, length(uAcross.zw + change), across));
        }

        vec3 colour = uPictureColors == 1 ? deepened(ownColour(oTex)) : uInk;
        // Colours are multiplied by alpha.
        tex = uTransparent == 1 ? vec4(colour * covered, covered) : vec4(mix(uPaper, colour, covered), 1.0);
        tex *= oTex.a;
    }

    finalColor = dryWet(oTex, tex, uDryWet);
}
