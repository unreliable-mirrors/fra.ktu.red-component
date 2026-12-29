in vec2 vTextureCoord;
out vec4 finalColor;

/** The hues around the middle of each block, for arms that don't twist. */
void main(){
    finalColor = inChannels(lookAround(vTextureCoord, 0.0).found);
}
