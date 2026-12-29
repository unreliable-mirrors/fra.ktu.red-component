in vec2 vTextureCoord;

uniform int uTones;

void main() {
    vec4 tex = texture(uTexture, vTextureCoord);
    finalColor = uTones == 1 ? tonesOf(tex) : hueOf(tex);
}
