in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;

/** The average hue of a block of pixels, multiplied by alpha, and the average alpha. */
void main(){
    int block = int(uBlock);
    vec2 sum = vec2(0.0);
    for (int x = 0; x < block; x++) {
        for (int y = 0; y < block; y++) {
            vec2 place = vTextureCoord + (vec2(x, y) + 0.5 - 0.5 * uBlock) * uInputSize.zw;
            vec4 tex = textureLod(uTexture, insideArea(place), 0.0);
            sum += vec2(hueOf(ownColour(tex)), 1.0) * tex.a;
        }
    }
    finalColor = inChannels(sum / (uBlock * uBlock));
}
