precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform sampler2D uOtherTexture;
uniform vec3 uOtherTint;
uniform mat3 uOtherMatrix;

/** For red, green and blue: the place of each in BLEND_MODES. */
uniform ivec3 uModes;

uniform vec4 uDryWet;

/** One channel, with the other layer on top. Both are from 0 to 1. */
float blend(int mode, float own, float other)
{
    if (mode == 1) { // multiply
        return own * other;
    }
    if (mode == 2) { // screen
        return 1.0 - (1.0 - own) * (1.0 - other);
    }
    if (mode == 3) { // overlay
        return own < 0.5 ? 2.0 * own * other : 1.0 - 2.0 * (1.0 - own) * (1.0 - other);
    }
    if (mode == 4) { // add
        return min(own + other, 1.0);
    }
    if (mode == 5) { // subtract
        return max(own - other, 0.0);
    }
    if (mode == 6) { // difference
        return abs(own - other);
    }
    if (mode == 7) { // lighten
        return max(own, other);
    }
    if (mode == 8) { // darken
        return min(own, other);
    }
    return other; // normal
}

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);

    vec2 otherCoord = (uOtherMatrix * vec3(vTextureCoord, 1.0)).xy;
    vec4 otherTex = texture(uOtherTexture, otherCoord) * vec4(uOtherTint, 1.0);
    bool isInside = otherCoord.x > 0.0 && otherCoord.x < 1.0 && otherCoord.y > 0.0 && otherCoord.y < 1.0;

    vec3 own = ownColour(oTex);
    vec3 other = ownColour(otherTex);
    vec3 blended = vec3(
        blend(uModes.r, own.r, other.r),
        blend(uModes.g, own.g, other.g),
        blend(uModes.b, own.b, other.b)
    );

    // Where the other layer is transparent, or isn't there, nothing changes.
    vec4 tex = oTex;
    if (isInside) {
        tex.rgb = mix(own, blended, otherTex.a) * oTex.a;
    }

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
