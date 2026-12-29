in vec2 vTextureCoord;

uniform int uIgnoreAlpha;
uniform vec4 uDryWet;

/** So little of the pixel itself counts too, so that there is always a colour where the blurred picture has almost none. */
const float OWN = 1.0 / 255.0;

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 color = blurredAt(vTextureCoord);

    if (uIgnoreAlpha == 1) {
        // Only the colours are blurred, and the shape stays sharp.
        color = vec4(ownColour(color + oTex * OWN), 1.0) * oTex.a;
    }

    finalColor = dryWet(oTex, color, uDryWet);
}
