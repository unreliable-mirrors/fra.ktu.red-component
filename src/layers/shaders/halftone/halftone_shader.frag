precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform vec4 uInputPixel;
uniform vec4 uInputClamp;

uniform vec2 uMiddle;
uniform float uCellSize;
uniform float uAngle;
uniform float uSoftness;
uniform int uCmyk;
uniform int uTransparent;
uniform vec4 uColor;

uniform vec4 uDryWet;

const float PI = 3.14159265358979;
// From the middle of a cell to its corner, in cells.
const float CORNER = 0.70710678;

vec2 turn(vec2 v, float degrees)
{
    float a = radians(degrees);
    return vec2(cos(a) * v.x - sin(a) * v.y, sin(a) * v.x + cos(a) * v.y);
}

/** The four corners of a square: 0 or 1 across, and 0 or 1 down. */
vec2 corner(int i)
{
    return vec2(mod(float(i), 2.0), i < 2 ? 0.0 : 1.0);
}

/** The picture's own colour around the middle of a cell, without its transparency. */
vec3 colourOfCell(vec2 cell, float size, float angle, vec3 own)
{
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 4; i++) {
        vec2 place = uMiddle + turn((cell + corner(i) * 0.5 - 0.25) * size, angle);
        sum += texture(uTexture, clamp(place * uInputSize.zw, uInputClamp.xy, uInputClamp.zw));
    }
    return sum.a > 0.0 ? clamp(sum.rgb / sum.a, 0.0, 1.0) : own;
}

/** How much of cyan, magenta, yellow and black makes this colour. */
vec4 inksOf(vec3 colour)
{
    float light = max(colour.r, max(colour.g, colour.b));
    return vec4(light > 0.0 ? 1.0 - colour / light : vec3(0.0), 1.0 - light);
}

/** How dark the colour is, or how much of one ink it has. */
float amountOf(vec3 colour, vec4 ink)
{
    return uCmyk == 1
        ? dot(inksOf(colour), ink)
        : 1.0 - dot(colour, vec3(0.299, 0.587, 0.114));
}

/**
 * How much of a pixel is covered by a dot, this far from the dot's middle. A dot covers as much of its cell as the
 * amount says: nothing at 0, and at 1 all of it, where it reaches into the cells beside it.
 */
float dotAt(float away, float amount, float size)
{
    // Across one pixel at least, so that the edge isn't jagged.
    float steepness = min(2.0 * PI * away, 10.0 * max(CORNER - away, 0.0));
    float edge = clamp((steepness + PI / size) / size, clamp(uSoftness, 0.0, 1.0), 1.0);

    // The part of the cell that is nearer to the middle than this.
    float nearer;
    if (away < 0.5) {
        nearer = PI * away * away;
    } else if (away < CORNER) {
        float left = (CORNER - away) / (CORNER - 0.5);
        nearer = 1.0 - (1.0 - PI / 4.0) * left * left;
    } else {
        nearer = 1.0 + edge * (away - CORNER) / (1.0 - CORNER);
    }
    // Up to where the dot goes, with half its edge beyond that. An edge that would go beyond the middle or the corner of the
    // cell is cut off there, so the dot goes a little further to cover as much as it should.
    float reach = amount;
    if (amount < 0.5 * edge) {
        reach = sqrt(2.0 * edge * amount) - 0.5 * edge;
    } else if (amount > 1.0 - 0.5 * edge) {
        reach = 1.0 + 0.5 * edge - sqrt(2.0 * edge * (1.0 - amount));
    }
    return clamp((reach - nearer) / edge + 0.5, 0.0, 1.0);
}

/** One grid of dots: how much of this pixel they cover. */
float grid(vec2 pixel, float size, float angle, vec4 ink, vec3 own)
{
    vec2 place = turn(pixel - uMiddle, -angle) / size;
    vec2 first = floor(place);
    float covered = 0.0;
    // A dot is never larger than to the middles of the cells beside it, so only these four can be here.
    for (int i = 0; i < 4; i++) {
        vec2 cell = first + corner(i);
        float amount = amountOf(colourOfCell(cell, size, angle, own), ink);
        covered = max(covered, dotAt(distance(place, cell), amount, size));
    }
    return covered;
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 tex = vec4(0.0);

    if (oTex.a > 0.0) {
        // The middle of the pixel, worked out exactly, as vTextureCoord is rounded differently in an export.
        vec2 pixel = (floor(vTextureCoord * uInputPixel.xy) + 0.5) * uInputPixel.zw * uInputSize.xy;
        vec3 own = clamp(oTex.rgb / oTex.a, 0.0, 1.0);
        float size = max(uCellSize, 1.0);

        // What it looks like on white paper, and how much of the paper shows.
        vec3 printed;
        float paper;
        if (uCmyk == 1) {
            float c = grid(pixel, size, uAngle + 15.0, vec4(1.0, 0.0, 0.0, 0.0), own);
            float m = grid(pixel, size, uAngle + 75.0, vec4(0.0, 1.0, 0.0, 0.0), own);
            float y = grid(pixel, size, uAngle, vec4(0.0, 0.0, 1.0, 0.0), own);
            float k = grid(pixel, size, uAngle + 45.0, vec4(0.0, 0.0, 0.0, 1.0), own);
            printed = (1.0 - vec3(c, m, y)) * (1.0 - k);
            paper = (1.0 - c) * (1.0 - m) * (1.0 - y) * (1.0 - k);
        } else {
            paper = 1.0 - grid(pixel, size, uAngle, vec4(0.0), own);
            printed = mix(uColor.rgb, vec3(1.0), paper);
        }
        tex = uTransparent == 1 ? vec4(printed - paper, 1.0 - paper) : vec4(printed, 1.0);
        // Colours are multiplied by alpha.
        tex *= oTex.a;
    }

    //DRY/WET
    gl_FragColor = (1.0-uDryWet)*oTex +uDryWet * tex;
}
