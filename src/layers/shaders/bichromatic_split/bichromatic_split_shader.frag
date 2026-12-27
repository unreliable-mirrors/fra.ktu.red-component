in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uLowColor;
uniform vec4 uHighColor;

uniform float uThreshold;
/** How many levels of lightness there are, or 0 for all of them. */
uniform float uSteps;
uniform int uFlatColors;
uniform vec4 uDryWet;

vec3 rgb2hsv(vec3 c)
{
    vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c)
{
    vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

float roundValue(float x) {
    return x - floor(x) > 0.5 ? ceil(x) : floor(x);
}

/** The first level is black and the last one white, as in Posterize. A single one is halfway. */
float inSteps(float light)
{
    if(uSteps < 1.0){
        return light;
    }
    if(uSteps < 2.0){
        return 0.5;
    }
    float scale = uSteps - 1.0;
    return roundValue(light * scale) / scale;
}

void main(){
    vec4 oTex = texture2D(uTexture, vTextureCoord);
    
    if(oTex.a == 0.0){
        gl_FragColor = oTex;
        return;
    }

    vec3 hsv = rgb2hsv(ownColour(oTex));
    vec3 result = hsv.z <= uThreshold ? uLowColor.rgb : uHighColor.rgb;

    if(uFlatColors == 0){
        vec3 refHsv = rgb2hsv(result);
        result = hsv2rgb(vec3(refHsv.x, refHsv.y, inSteps(hsv.z)));
    }
    vec4 tex = vec4(result * oTex.a, oTex.a);

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
