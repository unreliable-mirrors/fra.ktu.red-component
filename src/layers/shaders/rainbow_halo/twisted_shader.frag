in vec2 vTextureCoord;
layout(location = 0) out vec4 finalColor;
layout(location = 1) out vec4 secondColor;
layout(location = 2) out vec4 thirdColor;

/** What there is around the middle of each block, for arms that twist, in three textures. */
void main(){
    Around around = lookAround(vTextureCoord, 0.0);
    finalColor = vec4(around.found, around.squares.xy);
    secondColor = vec4(around.directions[0], around.directions[1]);
    thirdColor = vec4(around.squares.z, 0.0, 0.0, 0.0);
}
