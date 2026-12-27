precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

/** The sides of the picture, left, top, right and bottom, in pixels from where grids begin. They can be between two pixels. */
uniform vec4 uPicture;
/** The middles of the first and the last pixel of it that can be read. */
uniform vec4 uReadable;
uniform vec2 uCentre;
uniform float uSegments;
/** In radians. */
uniform float uAngle;
uniform float uZoom;

uniform vec4 uDryWet;

const float PI = 3.14159265358979;
/** When the picture gets smaller, each pixel is the average of this many places in a row at the most, and as many rows. */
const int MOST_PLACES = 4;

/** Goes back at the end, and forth again at the start, for as long as it takes. */
vec2 mirrored(vec2 place, vec2 start, vec2 end)
{
    vec2 size = max(end - start, 1.0);
    vec2 way = mod(place - start, 2.0 * size);
    return start + min(way, 2.0 * size - way);
}

/** What the pattern shows at a place. */
vec4 patternAt(vec2 place)
{
    vec2 away = place - uCentre;
    float far = length(away);
    // Clockwise from straight up. Each segment has a wedge and its mirror image, so any number of them closes the circle.
    float turned = far > 0.0 ? atan(away.x, -away.y) : 0.0;
    float segment = 2.0 * PI / uSegments;
    float inWedge = abs(turned - segment * floor(turned / segment + 0.5));

    float from = inWedge + uAngle;
    vec2 source = uCentre + far / uZoom * vec2(sin(from), -cos(from));
    source = mirrored(source, uPicture.xy, uPicture.zw);
    // What is outside the scene can be missing. Then the picture turns back where it ends.
    source = mirrored(source, uReadable.xy - 0.5, uReadable.zw + 0.5);
    // Nothing of what is around the picture gets blended in.
    source = clamp(source, uReadable.xy, uReadable.zw);
    return texture(uTexture, (source + uOrigin) * uInputSize.zw);
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixel = pixelAt(vTextureCoord);

    vec4 tex = oTex;
    // What other shaders drew around the picture stays.
    if (all(greaterThanEqual(pixel, uPicture.xy)) && all(lessThan(pixel, uPicture.zw))) {
        int places = int(clamp(ceil(1.0 / uZoom - 0.001), 1.0, float(MOST_PLACES)));
        tex = vec4(0.0);
        for (int i = 0; i < MOST_PLACES * MOST_PLACES; i++) {
            if (i >= places * places) {
                break;
            }
            int row = i / places;
            tex += patternAt(pixel - 0.5 + (vec2(i - row * places, row) + 0.5) / float(places));
        }
        tex /= float(places * places);
    }

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
