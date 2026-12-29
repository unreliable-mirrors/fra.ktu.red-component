in vec2 vTextureCoord;

uniform sampler2D uTexture;
uniform vec4 uColor1;
uniform vec4 uColor2;
uniform vec4 uColor3;
uniform vec4 uColor4;
uniform vec4 uColor5;
uniform int uOnlyHue;
uniform int uOnlySaturation;
uniform int uOnlyLightness;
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

float hueDistance(float h1, float h2)
{
    float d = abs(h1 - h2);
    return min(d, 1.0 - d);
}

// A colour of the palette whose channels are closer than this is a grey: nobody sees its hue.
const float GREY = 0.03;

void main(){
    vec4 oTex = texture(uTexture, vTextureCoord);
    vec3 hsv = rgb2hsv(ownColour(oTex));

    vec3 palette[5];
    palette[0] = uColor1.rgb;
    palette[1] = uColor2.rgb;
    palette[2] = uColor3.rgb;
    palette[3] = uColor4.rgb;
    palette[4] = uColor5.rgb;

    // The colour with the nearest hue, and the grey that is as light. Where some are equally near, the last one wins.
    vec3 colour = vec3(0.0);
    vec3 grey = vec3(0.0);
    float toColour = 999.0;
    float toGrey = 999.0;
    for(int i = 0; i < 5; i++){
        vec3 own = palette[i];
        vec3 candidate = rgb2hsv(own);
        float chroma = candidate.z - min(own.r, min(own.g, own.b));
        if(chroma < GREY){
            float far = abs(candidate.z - hsv.z);
            if(far <= toGrey){
                toGrey = far;
                grey = vec3(0.0, 0.0, candidate.z);
            }
        }else{
            float far = hueDistance(candidate.x, hsv.x);
            if(far <= toColour){
                toColour = far;
                colour = candidate;
            }
        }
    }

    // On the colour circle the greys are in the middle, the colours of the palette on the edge, and the pixel is as far out as it is
    // saturated. So a grey gets what is pale, or has a hue far from all the others.
    bool noColour = toColour > 1.0;
    bool noGrey = toGrey > 1.0;
    bool nearerToGrey = hsv.y * cos(toColour * 6.28318530718) < 0.5;
    bool isGrey = noColour || (!noGrey && nearerToGrey);
    vec3 target = isGrey ? grey : colour;

    // Without any of them it is the whole colour, as in Recolour.
    bool whole = uOnlyHue == 0 && uOnlySaturation == 0 && uOnlyLightness == 0;
    vec3 newColor = hsv;
    if(whole || uOnlyHue == 1){
        newColor.x = target.x;
        // A grey has no hue to give, so it takes the hue away.
        if(isGrey){
            newColor.y = 0.0;
        }
    }
    if(whole || uOnlySaturation == 1){
        newColor.y = target.y;
    }
    if(whole || uOnlyLightness == 1){
        newColor.z = target.z;
    }

    vec4 tex = vec4(hsv2rgb(newColor) * oTex.a, oTex.a);

    //DRY/WET
    gl_FragColor = dryWet(oTex, tex, uDryWet);
}
