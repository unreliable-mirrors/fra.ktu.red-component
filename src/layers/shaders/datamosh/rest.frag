void main()
{
    vec2 rest;
    dragAt(ivec2(gl_FragCoord.xy), rest);
    finalColor = packed(rest, REST_PARTS);
}
