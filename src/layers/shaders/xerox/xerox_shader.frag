in vec2 vTextureCoord;

uniform sampler2D uTexture;
/** The picture, blurred, and its place: see `smooth.frag`. */
uniform highp sampler2D uBlurred;
uniform highp vec3 uBlurredPlace;

/** Changes whenever there is new dirt. */
uniform int uMoment;
/** The shorter side of the scene, in pixels. All lengths below are parts of it. */
uniform float uShorter;
uniform float uGenerations;
uniform float uExposure;
uniform float uDrag;
uniform float uToner;
uniform float uDirt;
/** Multiplied by their alpha. */
uniform vec4 uPaper;
uniform vec4 uInk;

uniform vec4 uDryWet;

const vec3 LIGHT = vec3(0.299, 0.587, 0.114);
/** What stays when there is new dirt has this moment. */
const int ALWAYS = -1;
/** The scan goes down the picture, and what the drag does repeats itself so often, each time another way. */
const float TURN = 0.42;

// Each of these has random numbers of its own.
const float GRAIN = 1.0;
const float ROUGHNESS = 2.0;
const float CLOUDS = 3.0;
const float BANDS = 4.0;
const float FINE_BANDS = 5.0;
const float TEARS = 6.0;
const float SWAY = 7.0;
const float COLUMNS = 8.0;
const float SPECKS = 10.0;
const float HOLES = 20.0;
const float HAIRS = 30.0;
const float LINES = 32.0;

vec3 randomOf(vec2 cell, float kind, int moment)
{
    return randomAt(vec2(cell.x, cell.y + kind * 65536.0), moment);
}

/** Random numbers that go over smoothly from one whole place to the next. */
vec3 smoothRandom(vec2 at, float kind, int moment)
{
    vec2 cell = floor(at);
    vec2 t = at - cell;
    t = t * t * (3.0 - 2.0 * t);
    return mix(
        mix(randomOf(cell, kind, moment), randomOf(cell + vec2(1.0, 0.0), kind, moment), t.x),
        mix(randomOf(cell + vec2(0.0, 1.0), kind, moment), randomOf(cell + 1.0, kind, moment), t.x), t.y);
}

/** The same along a line, which is half the work. */
vec3 smoothRandom(float at, float row, float kind, int moment)
{
    float cell = floor(at);
    float t = at - cell;
    t = t * t * (3.0 - 2.0 * t);
    return mix(randomOf(vec2(cell, row), kind, moment), randomOf(vec2(cell + 1.0, row), kind, moment), t);
}

/** What was under the scanner when it was at this place. */
vec2 draggedFrom(vec2 at)
{
    // The paper is held, so the same line is copied again and again, and then let go. Each column tears a little elsewhere.
    vec3 wide = smoothRandom(at.x / 0.21, 0.0, COLUMNS, ALWAYS);
    vec3 fine = smoothRandom(at.x / 0.009, 1.0, COLUMNS, ALWAYS);
    float down = at.y + 0.16 * (wide.x - 0.5) + 0.012 * (fine.x - 0.5);
    float turn = floor(down / TURN);
    vec3 random = randomOf(vec2(0.0, turn), TEARS, ALWAYS);
    float start = 0.3 * random.y * TURN;
    float most = TURN - start;
    float width = smoothRandom(at.x / 0.3, turn, TEARS + 0.5, ALWAYS).y;
    // Its end is torn into threads, a few of them long.
    float thread = randomOf(vec2(floor(at.x / 0.0032), turn), TEARS + 0.25, ALWAYS).x;
    float held = most * clamp(1.7 * uDrag - 0.4 * random.x - 0.45 * width, 0.0, 1.0) * (0.55 + 0.2 * fine.y + 0.25 * thread * thread * thread);
    float since = down - turn * TURN - start;
    if (since > 0.0 && since < held) {
        at.y -= since * 0.97;
        at.x += since * (random.z - 0.5) * min(uDrag, 1.0);
    }
    vec3 sway = smoothRandom(at.y / 0.13, 0.0, SWAY, ALWAYS);
    at.x += 0.05 * uDrag * (sway.x - 0.5);
    return at;
}

/** Specks of all sizes, most of them small. Each is within a cell of its own. From 0 to 1. */
float specksAt(vec2 at, float cellSize, float share, float kind, float rough)
{
    vec2 cell = floor(at / cellSize);
    vec3 random = randomOf(cell, kind, uMoment);
    if (random.x >= share) {
        return 0.0;
    }
    vec3 more = randomOf(cell, kind + 1.0, uMoment);
    float radius = mix(0.04, 0.3, more.x * more.x * more.x * more.x) * cellSize;
    vec2 middle = (cell + 0.35 + 0.3 * random.yz) * cellSize;
    vec2 away = at - middle;
    away.x *= 0.7 + 0.6 * more.y;
    float edge = radius * (0.7 + 0.8 * rough);
    return clamp((edge - length(away)) * uShorter + 0.5, 0.0, 1.0);
}

/** A bent hair or a thread now and then. */
float hairAt(vec2 at, float share)
{
    const float SIZE = 0.23;
    vec2 cell = floor(at / SIZE);
    vec3 random = randomOf(cell, HAIRS, uMoment);
    if (random.x >= share) {
        return 0.0;
    }
    vec3 more = randomOf(cell, HAIRS + 1.0, uMoment);
    float angle = 6.2832 * more.x;
    vec2 away = at / SIZE - cell - 0.5;
    away = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * away;
    float size = mix(0.08, 0.32, random.y);
    float bend = away.x / size;
    float off = abs(away.y - (random.z - 0.5) * 0.3 * (bend * bend - 0.5) - 0.05 * (more.y - 0.5) * sin(5.0 * bend));
    float thickness = max(0.0011, 0.8 / uShorter);
    return abs(bend) < 1.0 ? clamp((0.5 * thickness - off * SIZE) * uShorter + 0.5, 0.0, 1.0) : 0.0;
}

/** Dirt on the glass makes lines along the whole scan. */
float linesAt(vec2 at, float share, float kind, float grain)
{
    const float SIZE = 0.09;
    float cell = floor(at.x / SIZE);
    vec3 random = randomOf(vec2(cell, 0.0), kind, uMoment);
    if (random.x >= share) {
        return 0.0;
    }
    float off = abs(at.x / SIZE - cell - 0.1 - 0.8 * random.y) * SIZE;
    float width = max(mix(0.0006, 0.0022, random.z * random.z), 0.5 / uShorter);
    float strength = smoothRandom(at.y / 0.11, cell, kind + 0.5, uMoment).x;
    return clamp((width - off) * uShorter + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.25, strength + 0.35 * random.z - 0.75 * grain);
}

void main()
{
    vec4 oTex = texture(uTexture, vTextureCoord);
    if (oTex.a <= 0.0) {
        finalColor = dryWet(oTex, vec4(0.0), uDryWet);
        return;
    }
    vec2 at = pixelAt(vTextureCoord) / uShorter;
    // From 0 to almost 1.
    float wear = 1.0 - exp(-0.28 * uGenerations);

    float grainSize = max(0.0016, 1.0 / uShorter);
    // The grain of the copies before is on the paper, so it is dragged along.
    vec2 from = uDrag > 0.0 ? draggedFrom(at) : at;
    vec3 grain = smoothRandom(at / grainSize, GRAIN, uMoment);
    vec3 rough = smoothRandom(from / (2.7 * grainSize), ROUGHNESS, uMoment);
    vec3 clouds = smoothRandom(at / 0.05, CLOUDS, ALWAYS);
    float speckle = 0.45 * grain.x + 0.55 * rough.x;

    // Each copy is a little softer, and its edges are more frayed.
    vec2 frayed = from + 0.0024 * sqrt(uGenerations) * (0.35 * grain.yz + 0.65 * rough.yz - 0.5);
    float soft = 0.0011 * sqrt(uGenerations);
    vec4 tex = textureLod(uTexture, coordOf(frayed * uShorter), 0.0);
    if (soft > 0.0) {
        for (int i = 0; i < 6; i++) {
            float angle = 1.0472 * float(i);
            vec2 to = frayed + soft * vec2(cos(angle), sin(angle));
            tex += textureLod(uTexture, coordOf(to * uShorter), 0.0);
        }
        tex /= 7.0;
    }
    // Where the layer isn't, the glass is empty.
    float there = clamp(2.0 * tex.a / oTex.a, 0.0, 1.0);
    float light = mix(1.0, dot(ownColour(tex), LIGHT), there);
    vec4 around = smoothAt(uBlurred, coordOf(from * uShorter), uBlurredPlace);
    float mean = around.a > 0.0 ? dot(ownColour(around), LIGHT) : 1.0;

    // More contrast with each copy, and more so between a place and what is around it.
    float level = mix(0.5, mean, 0.65 * wear) + 0.9 * (0.5 - uExposure);
    // What is dark all around clogs up.
    level += 0.018 * uGenerations * (0.62 - mean);
    float contrast = 1.0 + 1.3 * uGenerations;
    // Greys end as black or as white, so ever less of them is left as grain.
    float grainy = 0.55 * wear / (1.0 + 0.2 * uGenerations);
    float ink = clamp(0.5 + contrast * (level - light + grainy * (speckle - 0.5)), 0.0, 1.0);

    // Toner stays at the edges of what is black, and fades in the middle of it.
    float solid = smoothstep(0.35, 0.95, 1.0 - mean);
    float missing = wear * 0.5 * solid * clouds.x;
    if (uToner > 0.0) {
        float bands = smoothRandom(vec2(at.x / 0.075, at.y / 1.7), BANDS, ALWAYS).x;
        float fineBands = smoothRandom(vec2(at.x / 0.006, at.y / 0.9), FINE_BANDS, uMoment).x;
        missing += uToner * (0.9 * smoothstep(0.45, 0.85, bands) + 0.5 * smoothstep(0.5, 1.0, fineBands) + 0.35 * clouds.y);
    }
    ink *= 1.0 - smoothstep(speckle * 0.8 + 0.12, speckle * 0.8 + 0.36, missing);

    if (uDirt > 0.0) {
        float much = uDirt * (wear + 0.06 * uGenerations);
        float holes = max(specksAt(at, 0.017, 0.11 * much, HOLES, rough.y), linesAt(at, 0.2 * much, LINES + 2.0, speckle));
        ink *= 1.0 - holes;
        float dirt = max(specksAt(at, 0.011, 0.14 * much, SPECKS, rough.y), specksAt(at, 0.05, 0.12 * much, SPECKS + 3.0, rough.z));
        dirt = max(dirt, hairAt(at, 0.13 * much));
        dirt = max(dirt, linesAt(at, 0.22 * much, LINES, speckle));
        ink = max(ink, dirt);
    }

    finalColor = dryWet(oTex, mix(uPaper, uInk, ink) * oTex.a, uDryWet);
}
