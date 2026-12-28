in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform float uLevels;
uniform float uOffset;
uniform vec4 uDryWet;

// Halfway goes down. Graphics cards round what is exactly halfway to either side of it, so a hair more counts as halfway too.
float roundValue(float x) {
    return x - floor(x) > 0.5001 ? ceil(x) : floor(x);
}

vec3 rgb2hsv(vec3 c) {
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c) {
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

void main() {
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec4 color = oTex;

    float levels = max(uLevels, 2.0);
    color.xyz = rgb2hsv(color.xyz);
    color.x = roundValue(color.x * levels) / levels;
    color.x = fract(color.x + (uOffset / 360.0));
    color.xyz = hsv2rgb(color.xyz);

    gl_FragColor = dryWet(oTex, color, uDryWet);
}
