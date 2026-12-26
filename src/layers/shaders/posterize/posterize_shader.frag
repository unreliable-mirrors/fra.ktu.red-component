in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform float uLevels;
uniform float uThreshold;
uniform vec4 uDryWet;

float roundValue(float x) {
    return x - floor(x) > uThreshold ? ceil(x) : floor(x);
}

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);

    // Avoid division by zero and preserve a minimum of 2 discrete levels.
    float levels = max(uLevels, 2.0);
    float scale = levels - 1.0;

    vec4 tex = vec4(ownColour(oTex), oTex.a);
    tex.r = roundValue(tex.r * scale) / scale;
    tex.g = roundValue(tex.g * scale) / scale;
    tex.b = roundValue(tex.b * scale) / scale;
    tex.rgb *= tex.a;

    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
