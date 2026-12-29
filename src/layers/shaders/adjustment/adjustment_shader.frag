precision highp float;
in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform float uGamma;
uniform float uContrast;
uniform float uSaturation;
uniform float uBrightness;
uniform vec4 uColor;
uniform vec4 uDryWet;

/** Nothing can be divided by 0. With this little, all that isn't white is black already. */
const float LEAST_GAMMA = 0.0001;

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);

    vec4 tex = oTex;
    if (tex.a > 0.0) {
        vec3 rgb = pow(ownColour(tex), vec3(1.0 / max(uGamma, LEAST_GAMMA)));
        rgb = mix(
            vec3(0.5),
            mix(vec3(dot(vec3(0.2125, 0.7154, 0.0721), rgb)), rgb, uSaturation),
            uContrast
        );
        rgb *= uColor.rgb;

        // More than opaque doesn't exist, and must not make the colours brighter.
        tex.a = clamp(tex.a * uColor.a, 0.0, 1.0);
        tex.rgb = rgb * uBrightness * tex.a;
    }

    // DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
