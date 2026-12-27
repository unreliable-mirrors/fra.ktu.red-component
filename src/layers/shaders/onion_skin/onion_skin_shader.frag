precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;

// Also in the TypeScript file.
const int MOST_COPIES = 12;
uniform highp sampler2D uCopy0;
uniform highp sampler2D uCopy1;
uniform highp sampler2D uCopy2;
uniform highp sampler2D uCopy3;
uniform highp sampler2D uCopy4;
uniform highp sampler2D uCopy5;
uniform highp sampler2D uCopy6;
uniform highp sampler2D uCopy7;
uniform highp sampler2D uCopy8;
uniform highp sampler2D uCopy9;
uniform highp sampler2D uCopy10;
uniform highp sampler2D uCopy11;

/** So many of them are there. The first is the newest. */
uniform int uCount;
/** Where each copy is, as left, top, width and height, in pixels of the picture. */
uniform vec4 uPlaces[MOST_COPIES];
/** Which part of its texture has the copy, as width and height, how opaque it is, and how large its pixels are. */
uniform vec4 uLooks[MOST_COPIES];
/** The colour, and how much of it the copies have. */
uniform vec4 uTint;
uniform int uFront;
uniform vec4 uDryWet;

/** Puts a copy below those that are there already. Around its place there is nothing. */
void add(inout vec4 copies, highp sampler2D copy, vec4 place, vec4 look, vec2 pixel)
{
    vec2 there = pixel - place.xy;
    if (any(lessThan(there, vec2(0.0))) || any(greaterThanEqual(there, place.zw))) {
        return;
    }
    // The rest of the texture mustn't be mixed in at the edges.
    there = min(there, place.zw - 0.5 * look.w);
    vec4 tex = texture(copy, there / place.zw * look.xy);
    // As light as it was. That way a photo is still one in one colour.
    float light = max(tex.r, max(tex.g, tex.b));
    tex.rgb = mix(tex.rgb, uTint.rgb * light, uTint.a);
    copies += tex * look.z * (1.0 - copies.a);
}

#define ADD(i, copy) if (uCount > i) add(copies, copy, uPlaces[i], uLooks[i], pixel)

void main()
{
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec2 pixel = middleOfPixel(vTextureCoord);

    vec4 copies = vec4(0.0);
    ADD(0, uCopy0);
    ADD(1, uCopy1);
    ADD(2, uCopy2);
    ADD(3, uCopy3);
    ADD(4, uCopy4);
    ADD(5, uCopy5);
    ADD(6, uCopy6);
    ADD(7, uCopy7);
    ADD(8, uCopy8);
    ADD(9, uCopy9);
    ADD(10, uCopy10);
    ADD(11, uCopy11);

    vec4 tex = uFront == 1
        ? copies + oTex * (1.0 - copies.a)
        : oTex + copies * (1.0 - oTex.a);

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
