/**
 * Strange Attractor Visualizations: the engine
 *
 * Moves the particles, draws them and handles the camera. It knows nothing
 * about fingers or keys: controls.js turns those into calls on `engine`.
 *
 * All motion is measured in seconds, never in frames, so a 120 Hz iPad and a
 * 60 Hz laptop show the same thing at the same speed.
 */

// ── Dials ──────────────────────────────────────────────────────────

const PACE = 0.34;          // how far particles travel per second, in attractor radii
const TRAIL = 0.55;         // seconds for a trail to fade to about a third
const TURN = 0.09;          // idle rotation, radians per second
const MORPH = 1.5;          // seconds to change from one attractor to the next
const RENEWAL = 22;         // average seconds before a particle is placed afresh
const BRIGHTNESS = 0.42;

// ── Set-up ─────────────────────────────────────────────────────────

const engine = (function () {

    const canvas = document.getElementById('stage');
    const gl = canvas.getContext('webgl2', {
        alpha: false, antialias: false, depth: false, powerPreference: 'high-performance'
    });
    if (!gl) {
        document.body.classList.add('unsupported');
        return null;
    }

    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const smallScreen = Math.min(screen.width, screen.height) < 600;
    const COUNTS = smallScreen
        ? { flow: 12000, map: 36000, swarm: 7000 }
        : { flow: 18000, map: 60000, swarm: 12000 };
    const MAX = COUNTS.map;
    const CLOUD = 24000;    // points sampled from each attractor, see measure()
    const EYE = 3.4;        // camera distance, in attractor radii

    const sim = new Float32Array(MAX * 3);      // state in the attractor's own units
    const vel = new Float32Array(MAX * 3);      // only used by the swarm
    const home = new Float32Array(MAX * 4);     // where the simulation wants each particle
    const shown = new Float32Array(MAX * 4);    // where it is drawn, plus its tint
    const from = new Float32Array(MAX * 3);     // where it was when a morph began
    const age = new Float32Array(MAX);
    const arrived = new Uint8Array(MAX);
    const noise = new Float32Array(MAX * 4);    // fixed random numbers per particle
    for (let i = 0; i < noise.length; i++) noise[i] = Math.random();

    let index = -1, def = null, count = 0, quality = 1;
    let morphTime = 0, morphLength = 0, morphStagger = 0;
    let hold = null;            // { x, y } in CSS pixels while particles are gathered
    let clock = 0, sinceTouch = 10, snap = true;
    let glare = 1;              // dims the light while all particles are in one place
    let sinceRelease = 100;

    const out = new Float64Array(3);

    // ── Measuring an attractor ─────────────────────────────────────
    // Sample points all over it, once, to learn its centre, size and natural
    // speed. Those three numbers replace hand-tuned zooms and time steps.

    function rk4(d, p, h) {
        const x = p[0], y = p[1], z = p[2];
        d.flow(x, y, z, out);
        const ax = out[0], ay = out[1], az = out[2];
        d.flow(x + h / 2 * ax, y + h / 2 * ay, z + h / 2 * az, out);
        const bx = out[0], by = out[1], bz = out[2];
        d.flow(x + h / 2 * bx, y + h / 2 * by, z + h / 2 * bz, out);
        const cx = out[0], cy = out[1], cz = out[2];
        d.flow(x + h * cx, y + h * cy, z + h * cz, out);
        p[0] = x + h / 6 * (ax + 2 * bx + 2 * cx + out[0]);
        p[1] = y + h / 6 * (ay + 2 * by + 2 * cy + out[1]);
        p[2] = z + h / 6 * (az + 2 * bz + 2 * cz + out[2]);
    }

    function hop(d, p) {
        d.map(p[0], p[1], p[2], out);
        p[0] = out[0]; p[1] = out[1]; p[2] = out[2];
    }

    // Orbits all begin on one line, so follow each for a random while first;
    // otherwise that line and its first few images show up as bright rays.
    function sow(d, p) {
        d.spawn(p);
        for (let n = Math.random() * 60; n > 0; n--) {
            hop(d, p);
            if (d.escaped(p[0], p[1])) d.spawn(p);
        }
    }

    function measure(d) {
        if (d.cloud || d.kind === 'swarm') return;
        const cloud = new Float32Array(CLOUD * 3);
        const p = [0, 0, 0];

        if (d.spawn) {
            d.drift(0);
            for (let i = 0; i < CLOUD; i++) {
                sow(d, p);
                cloud.set(p, i * 3);
            }
        } else {
            const runs = d.kind === 'flow' ? 12 : 1;
            const each = CLOUD / runs;
            for (let r = 0; r < runs; r++) {
                for (let k = 0; k < 3; k++) p[k] = (d.seed[k] || 0) * (1 + 0.002 * r);
                for (let n = 0; n < 4000; n++) d.flow ? rk4(d, p, d.step) : hop(d, p);
                for (let i = 0; i < each; i++) {
                    if (d.flow) for (let n = 0; n < 3; n++) rk4(d, p, d.step);
                    else hop(d, p);
                    cloud.set(p, (r * each + i) * 3);
                }
            }
        }

        const percentile = function (values, q) {
            values.sort();
            return values[Math.floor((values.length - 1) * q)];
        };
        d.centre = [0, 1, 2].map(function (k) {
            const axis = new Float32Array(CLOUD);
            for (let i = 0; i < CLOUD; i++) axis[i] = cloud[i * 3 + k];
            return (percentile(axis, 0.003) + percentile(axis, 0.997)) / 2;
        });
        const reach = new Float32Array(CLOUD);
        let speed = 0;
        for (let i = 0; i < CLOUD; i++) {
            const x = cloud[i * 3], y = cloud[i * 3 + 1], z = cloud[i * 3 + 2];
            reach[i] = Math.hypot(x - d.centre[0], y - d.centre[1], z - d.centre[2]);
            if (d.flow) {
                d.flow(x, y, z, out);
                speed += Math.hypot(out[0], out[1], out[2]);
            }
        }
        d.radius = percentile(reach, 0.985) / (d.fit || 1);
        d.speed = speed / CLOUD;
        d.cloud = cloud;
    }

    // ── Particles ──────────────────────────────────────────────────

    const seedling = [0, 0, 0];

    function place(i) {
        const s = i * 3;
        if (def.kind === 'swarm') {
            const edge = visible();
            sim[s] = (Math.random() * 2 - 1) * edge.x * 1.1;
            sim[s + 1] = (Math.random() * 2 - 1) * edge.y * 1.1;
            sim[s + 2] = (Math.random() - 0.5) * 0.3;
            vel[s] = vel[s + 1] = vel[s + 2] = 0;
        } else if (def.spawn) {
            sow(def, seedling);
            sim[s] = seedling[0]; sim[s + 1] = seedling[1]; sim[s + 2] = seedling[2];
        } else {
            const c = Math.floor(Math.random() * CLOUD) * 3;
            // Maps need a nudge, or every point would retrace the sampled ones.
            // Flows look better without: their shared paths show as fine threads.
            const nudge = def.kind === 'map' ? def.radius * 0.004 : 0;
            sim[s] = def.cloud[c] + (Math.random() - 0.5) * nudge;
            sim[s + 1] = def.cloud[c + 1] + (Math.random() - 0.5) * nudge;
            sim[s + 2] = def.cloud[c + 2];
        }
        age[i] = Math.random() * 0.5;
    }

    // The sign of `tint` tells the shader whether the particle glided here
    // (draw the path) or jumped (draw only the point).
    function settle(i, tint, jumped) {
        const s = i * 3, h = i * 4;
        home[h] = (sim[s] - def.centre[0]) / def.radius;
        home[h + 1] = (sim[s + 1] - def.centre[1]) / def.radius * (def.flipY ? -1 : 1);
        home[h + 2] = (sim[s + 2] - def.centre[2]) / def.radius;
        home[h + 3] = jumped ? -tint - 0.001 : tint + 0.001;
    }

    const point = [0, 0, 0];

    function moveFlow(dt) {
        const advance = dt * PACE * (calm.matches ? 0.5 : 1) * def.radius / def.speed;
        const steps = Math.max(1, Math.ceil(advance / def.step));
        const h = advance / steps;
        const limit = def.radius * 3;
        // After letting go, fill the shape in again a little faster
        const renew = dt / (sinceRelease < 14 ? RENEWAL / 3 : RENEWAL);
        for (let i = 0; i < count; i++) {
            const s = i * 3;
            const x = sim[s], y = sim[s + 1], z = sim[s + 2];
            point[0] = x; point[1] = y; point[2] = z;
            for (let n = 0; n < steps; n++) rk4(def, point, h);
            const far = Math.hypot(point[0] - def.centre[0],
                point[1] - def.centre[1], point[2] - def.centre[2]);
            let jumped = false;
            // `!(far < limit)` also catches NaN
            if (!(far < limit) || Math.random() < renew) {
                place(i);
                jumped = true;
            } else {
                sim[s] = point[0]; sim[s + 1] = point[1]; sim[s + 2] = point[2];
            }
            const pace = Math.hypot(point[0] - x, point[1] - y, point[2] - z) / advance / def.speed;
            settle(i, jumped ? 0.3 : Math.min(1, Math.max(0, (pace - 0.4) / 1.8)), jumped);
        }
    }

    function moveMap() {
        if (def.drift) def.drift(clock);
        for (let i = 0; i < count; i++) {
            const s = i * 3;
            if (arrived[i] && !hold) {
                point[0] = sim[s]; point[1] = sim[s + 1]; point[2] = sim[s + 2];
                hop(def, point);
                age[i] += def.lifetime ? 1 / def.lifetime : 0;
                if (!(Math.abs(point[0]) + Math.abs(point[1]) < 50) || age[i] > 1 ||
                    (def.escaped && def.escaped(point[0], point[1]))) {
                    place(i);
                } else {
                    sim[s] = point[0]; sim[s + 1] = point[1]; sim[s + 2] = point[2];
                }
            }
            settle(i, 0, true);
            home[i * 4 + 3] = -Math.min(1, Math.max(0, home[i * 4 + 2] * 0.75 + 0.5)) - 0.001;
        }
    }

    // Attractor 0: everything falls towards one point. The pull weakens with
    // distance, a little sideways push turns the fall into a spiral, and
    // whatever reaches the middle starts again somewhere else.
    const lure = { x: 0, y: 0, tx: 0, ty: 0, idle: 10 };

    function moveSwarm(dt, newFrame) {
        const edge = visible();
        lure.idle += dt;
        if (lure.idle > 2.5) {
            lure.tx = edge.x * 0.5 * Math.sin(clock * 0.31);
            lure.ty = edge.y * 0.45 * Math.sin(clock * 0.47 + 1);
        }
        const follow = 1 - Math.exp(-dt * (lure.idle > 2.5 ? 1.2 : 9));
        lure.x += (lure.tx - lure.x) * follow;
        lure.y += (lure.ty - lure.y) * follow;

        const pace = calm.matches ? 0.5 : 1;
        const drag = 2.6, pull = 0.42 * pace, swirl = 0.20 * pace;
        const keep = Math.exp(-dt * drag);
        for (let i = 0; i < count; i++) {
            const s = i * 3;
            const dx = lure.x - sim[s], dy = lure.y - sim[s + 1], dz = -sim[s + 2];
            const r2 = dx * dx + dy * dy + dz * dz;
            const g = 1 / (r2 + 0.004);
            vel[s] = vel[s] * keep + (pull * dx - swirl * dy) * g * dt;
            vel[s + 1] = vel[s + 1] * keep + (pull * dy + swirl * dx) * g * dt;
            vel[s + 2] = vel[s + 2] * keep + pull * dz * g * dt;
            sim[s] += vel[s] * dt;
            sim[s + 1] += vel[s + 1] * dt;
            sim[s + 2] += vel[s + 2] * dt;
            let jumped = !newFrame && home[i * 4 + 3] < 0;
            if (r2 < 0.0012 || Math.abs(sim[s]) > edge.x * 1.6 || Math.abs(sim[s + 1]) > edge.y * 1.6) {
                place(i);
                jumped = true;
            }
            const speed = Math.hypot(vel[s], vel[s + 1]);
            const h = i * 4, tint = Math.min(1, speed * 1.6);
            home[h] = sim[s]; home[h + 1] = sim[s + 1]; home[h + 2] = sim[s + 2];
            home[h + 3] = jumped ? -tint - 0.001 : tint + 0.001;
        }
    }

    // ── From where a particle belongs to where it is drawn ─────────

    function present(dt) {
        if (hold) return gather(dt);

        const morphing = morphTime < morphLength + morphStagger;
        if (!morphing) {
            shown.set(home.subarray(0, count * 4));
            return;
        }
        morphTime += dt;
        const over = morphTime >= morphLength + morphStagger;
        const arc = calm.matches ? 0 : 0.35;
        for (let i = 0; i < count; i++) {
            const h = i * 4, s = i * 3;
            if (arrived[i]) {
                shown[h] = home[h]; shown[h + 1] = home[h + 1]; shown[h + 2] = home[h + 2];
                shown[h + 3] = home[h + 3];
                continue;
            }
            const t = Math.min(1, Math.max(0, (morphTime - noise[h] * morphStagger) / morphLength));
            const e = t * t * t * (t * (6 * t - 15) + 10);
            const bulge = Math.sin(Math.PI * e) * arc;
            shown[h] = from[s] + (home[h] - from[s]) * e + (noise[h + 1] - 0.5) * bulge;
            shown[h + 1] = from[s + 1] + (home[h + 1] - from[s + 1]) * e + (noise[h + 2] - 0.5) * bulge;
            shown[h + 2] = from[s + 2] + (home[h + 2] - from[s + 2]) * e + (noise[h + 3] - 0.5) * bulge;
            shown[h + 3] = Math.abs(home[h + 3]);
            if (t >= 1 || over) arrived[i] = 1;
        }
    }

    function gather(dt) {
        const p = toWorld(hold.x, hold.y);
        const ax = rot[6], ay = rot[7], az = rot[8];    // line of sight
        const spin = clock * 1.4;
        for (let i = 0; i < count; i++) {
            const h = i * 4;
            const a = noise[h] * 6.2832 + spin * (0.5 + noise[h + 1]);
            const b = noise[h + 2] * 6.2832 + spin * 0.6;
            const r = 0.02 + 0.2 * noise[h + 3] * noise[h + 3];
            const dx = p[0] + r * Math.cos(a) * Math.sin(b) - shown[h];
            const dy = p[1] + r * Math.sin(a) * Math.sin(b) - shown[h + 1];
            const dz = p[2] + r * Math.cos(b) - shown[h + 2];
            const k = 1 - Math.exp(-dt * (1.6 + 5 * noise[h + 1] * noise[h + 1]));
            const w = k * 0.55;                         // sideways share: a spiral, not a line
            shown[h] += dx * k + (ay * dz - az * dy) * w;
            shown[h + 1] += dy * k + (az * dx - ax * dz) * w;
            shown[h + 2] += dz * k + (ax * dy - ay * dx) * w;
            shown[h + 3] = Math.min(1, 0.25 + Math.hypot(dx, dy, dz)) + 0.001;
        }
    }

    function startMorph(length, stagger) {
        for (let i = 0; i < count; i++) {
            from[i * 3] = shown[i * 4];
            from[i * 3 + 1] = shown[i * 4 + 1];
            from[i * 3 + 2] = shown[i * 4 + 2];
            arrived[i] = 0;
        }
        morphTime = 0;
        morphLength = length;
        morphStagger = stagger;
    }

    // ── Camera ─────────────────────────────────────────────────────
    // A plain rotation matrix turned around the screen's own axes, so the
    // side facing the visitor always follows their finger.

    const rot = new Float32Array(9);
    let zoom = 1, zoomTo = 1, spinX = 0, spinY = 0, idleTurn = 0, turned = 0;

    function lookFrom(turn, tilt) {
        // Some attractors stand along their z axis; start with that pointing up
        rot.set(def.upright ? [1, 0, 0, 0, 0, 1, 0, -1, 0] : [1, 0, 0, 0, 1, 0, 0, 0, 1]);
        turnBy(turn, 0);
        turnBy(0, tilt);
    }

    function turnBy(ax, ay) {
        const ca = Math.cos(ax), sa = Math.sin(ax), cb = Math.cos(ay), sb = Math.sin(ay);
        for (let k = 0; k < 3; k++) {
            const x = rot[k], y = rot[3 + k], z = rot[6 + k];
            const nx = x * ca + z * sa, nz = z * ca - x * sa;
            rot[k] = nx;
            rot[3 + k] = y * cb + nz * sb;
            rot[6 + k] = nz * cb - y * sb;
        }
        turned += Math.abs(ax) + Math.abs(ay);
    }

    function straighten() {     // undo the rounding errors of many small turns
        let l = Math.hypot(rot[0], rot[1], rot[2]);
        for (let k = 0; k < 3; k++) rot[k] /= l;
        const d = rot[0] * rot[3] + rot[1] * rot[4] + rot[2] * rot[5];
        for (let k = 0; k < 3; k++) rot[3 + k] -= d * rot[k];
        l = Math.hypot(rot[3], rot[4], rot[5]);
        for (let k = 0; k < 3; k++) rot[3 + k] /= l;
        rot[6] = rot[1] * rot[5] - rot[2] * rot[4];
        rot[7] = rot[2] * rot[3] - rot[0] * rot[5];
        rot[8] = rot[0] * rot[4] - rot[1] * rot[3];
    }

    // One attractor radius in CSS pixels, leaving room for the title and controls
    function radiusPx() {
        return Math.max(90, Math.min(innerWidth * 0.46, (innerHeight - 160) * 0.47));
    }

    function visible() {        // half the screen, in radii
        const r = radiusPx() * zoom;
        return { x: innerWidth / 2 / r, y: innerHeight / 2 / r };
    }

    function toView(x, y) {
        const r = radiusPx() * zoom;
        return [(x - innerWidth / 2) / r, (innerHeight / 2 - y) / r];
    }

    function toWorld(x, y) {
        const v = toView(x, y);
        return [0, 1, 2].map(function (k) { return rot[k] * v[0] + rot[3 + k] * v[1]; });
    }

    function moveCamera(dt) {
        sinceTouch += dt;
        zoom += (zoomTo - zoom) * (1 - Math.exp(-dt * 12));
        if (def.kind === 'swarm') return;
        if (spinX || spinY) {
            turnBy(spinX * dt, spinY * dt);
            const slow = Math.exp(-dt * 2.4);
            spinX *= slow; spinY *= slow;
            if (Math.abs(spinX) + Math.abs(spinY) < 0.004) spinX = spinY = 0;
        }
        const wanted = calm.matches || hold || sinceTouch < 1.2 ? 0 : 1;
        idleTurn += (wanted - idleTurn) * (1 - Math.exp(-dt * 1.5));
        // Flat maps sway around their best side; everything else keeps turning
        const rate = def.kind === 'map' ? 0.08 * Math.cos(clock * 0.2) : TURN;
        turnBy(rate * idleTurn * dt, 0);
        straighten();
    }

    // ── Drawing ────────────────────────────────────────────────────
    // Light is added up in a floating-point texture that fades a little every
    // frame, then compressed to screen colours like a photographic exposure.

    function build(vertex, fragment) {
        const program = gl.createProgram();
        [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(function (part) {
            const shader = gl.createShader(part[0]);
            gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + part[1]);
            gl.compileShader(shader);
            if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost())
                throw new Error(gl.getShaderInfoLog(shader));
            gl.attachShader(program, shader);
        });
        gl.linkProgram(program);
        const uniforms = {};
        const total = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) || 0;
        for (let i = 0; i < total; i++) {
            const name = gl.getActiveUniform(program, i).name;
            uniforms[name] = gl.getUniformLocation(program, name);
        }
        return { program: program, at: uniforms };
    }

    const WHOLE_SCREEN = [
        'void main() {',
        '    vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);',
        '    gl_Position = vec4(p, 0.0, 1.0);',
        '}'
    ].join('\n');

    const fadePass = build(WHOLE_SCREEN, [
        'out vec4 colour;',
        'void main() { colour = vec4(0.0); }'
    ].join('\n'));

    const particlePass = build([
        'layout(location = 0) in vec4 before;',
        'layout(location = 1) in vec4 now;',
        'uniform mat3 rot;',
        'uniform vec2 scale;',
        'uniform float part, size, eye, gain;',
        'uniform vec3 slow, fast;',
        'out vec3 light;',
        'void main() {',
        '    vec3 p = rot * mix(before.xyz, now.xyz, now.w < 0.0 ? 1.0 : part);',
        '    float near = eye / max(eye + p.z, 0.4);',
        '    gl_Position = vec4(p.xy * scale * near, 0.0, 1.0);',
        '    gl_PointSize = max(size * near, 1.0);',
        '    light = mix(slow, fast, abs(now.w)) * gain * near * near;',
        '}'
    ].join('\n'), [
        'in vec3 light;',
        'out vec4 colour;',
        'void main() {',
        '    float r = length(gl_PointCoord - 0.5) * 2.0;',
        '    colour = vec4(light * smoothstep(1.1, 0.3, r), 1.0);',
        '}'
    ].join('\n'));

    const developPass = build(WHOLE_SCREEN, [
        'uniform sampler2D exposure;',
        'out vec4 colour;',
        'void main() {',
        '    vec3 c = texelFetch(exposure, ivec2(gl_FragCoord.xy), 0).rgb;',
        // Compress brightness but keep the hue; only the densest light turns white
        '    float level = max(max(c.r, c.g), max(c.b, 1e-5));',
        '    vec3 hue = mix(c / level, vec3(1.0), 0.75 * smoothstep(1.5, 9.0, level));',
        '    c = hue * pow(1.0 - exp(-level), 0.8);',
        '    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5);',
        '    colour = vec4(c + (grain - 0.5) / 255.0, 1.0);',
        '}'
    ].join('\n'));

    const deep = !!(gl.getExtension('EXT_color_buffer_float') ||
        gl.getExtension('EXT_color_buffer_half_float'));
    const exposure = gl.createTexture();
    const target = gl.createFramebuffer();
    const buffers = [gl.createBuffer(), gl.createBuffer()];
    const emptyArray = gl.createVertexArray();
    const arrays = [0, 1].map(function (now) {
        const array = gl.createVertexArray();
        gl.bindVertexArray(array);
        [buffers[1 - now], buffers[now]].forEach(function (buffer, slot) {
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, shown.byteLength, gl.DYNAMIC_DRAW);
            gl.enableVertexAttribArray(slot);
            gl.vertexAttribPointer(slot, 4, gl.FLOAT, false, 0, 0);
        });
        return array;
    });
    let turn = 0, pixelRatio = 1;

    function resize() {
        pixelRatio = Math.min(devicePixelRatio || 1, 2);
        const w = Math.round(innerWidth * pixelRatio), h = Math.round(innerHeight * pixelRatio);
        if (canvas.width === w && canvas.height === h) return;
        canvas.width = w;
        canvas.height = h;
        gl.bindTexture(gl.TEXTURE_2D, exposure);
        gl.texImage2D(gl.TEXTURE_2D, 0, deep ? gl.RGBA16F : gl.RGBA8, w, h, 0,
            gl.RGBA, deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, exposure, 0);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
    }

    function draw(dt) {
        resize();

        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[turn]);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, shown, 0, count * 4);
        if (snap) {
            gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1 - turn]);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, shown, 0, count * 4);
            snap = false;
        }

        // Shorter trails while the view turns fast, or they would smear.
        // Maps have no trails, only enough memory to look solid.
        const base = def.kind === 'map' ? Math.max(0.14, 7 * dt) : TRAIL;
        const trail = base / (1 + 0.9 * Math.max(0, turned / dt - 0.15));
        turned = 0;

        gl.bindFramebuffer(gl.FRAMEBUFFER, target);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.enable(gl.BLEND);
        gl.useProgram(fadePass.program);
        gl.bindVertexArray(emptyArray);
        const keep = Math.exp(-dt / trail);
        gl.blendColor(keep, keep, keep, keep);
        gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        // Draw each particle a few times along the path it just travelled so
        // trails stay unbroken, then share its light between those copies.
        const r = radiusPx() * pixelRatio;
        const size = Math.max(2, (def.kind === 'map' ? 1.25 : 1.7) * pixelRatio) * Math.pow(zoom, 0.4);
        const busy = hold || morphTime < morphLength + morphStagger || def.kind === 'swarm';
        const copies = busy ? 4 : def.kind === 'map' ? 1
            : Math.min(4, Math.max(1, Math.ceil(PACE * r * zoom * dt * 2 / size)));
        const area = 0.45 * size * size;
        let gain = BRIGHTNESS * glare * 3.1 * r * r * dt / (count * copies * area * base);
        if (!deep) gain = Math.max(gain, 0.06);

        gl.useProgram(particlePass.program);
        gl.bindVertexArray(arrays[turn]);
        gl.uniformMatrix3fv(particlePass.at.rot, true, rot);
        gl.uniform2f(particlePass.at.scale, 2 * r * zoom / canvas.width, 2 * r * zoom / canvas.height);
        gl.uniform1f(particlePass.at.size, size);
        gl.uniform1f(particlePass.at.eye, EYE);
        gl.uniform1f(particlePass.at.gain, gain);
        gl.uniform3fv(particlePass.at.slow, def.colors[0]);
        gl.uniform3fv(particlePass.at.fast, def.colors[1]);
        gl.blendFunc(gl.ONE, gl.ONE);
        for (let c = 1; c <= copies; c++) {
            gl.uniform1f(particlePass.at.part, c / copies);
            gl.drawArrays(gl.POINTS, 0, count);
        }

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.disable(gl.BLEND);
        gl.useProgram(developPass.program);
        gl.bindVertexArray(emptyArray);
        gl.bindTexture(gl.TEXTURE_2D, exposure);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        turn = 1 - turn;
    }

    // ── Main loop ──────────────────────────────────────────────────

    let last = 0, work = 0, frames = 0, since = 0;

    function advance(dt) {
        clock += dt;
        sinceRelease += dt;
        glare += ((hold ? 0.18 : 1) - glare) * (1 - Math.exp(-dt * (hold ? 1.6 : 0.35)));
        moveCamera(dt);
        if (def.kind === 'flow') moveFlow(dt);
        else if (def.kind === 'map') moveMap();
        else {
            // The pull is steep near the middle, so always take small steps
            const steps = Math.ceil(dt * 120 - 0.01);
            for (let n = 0; n < steps; n++) moveSwarm(dt / steps, n === 0);
        }
        present(dt);
    }

    function frame(now) {
        requestAnimationFrame(frame);
        // A pause (hidden tab, slow device) must not turn into a leap
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        const began = performance.now();
        advance(dt);
        draw(dt);

        // Use fewer particles when the work takes up too much of each frame.
        // A 120 Hz screen allows half the time a 60 Hz one does.
        work += performance.now() - began;
        since += dt * 1000;
        if (++frames === 90) {
            if (work > since * 0.6 && quality > 0.35) {
                quality *= 0.75;
                count = Math.round(COUNTS[def.kind] * quality);
            }
            work = frames = since = 0;
        }
    }

    // ── What the controls can do ───────────────────────────────────

    function show(next) {
        next = (next + attractors.length) % attractors.length;
        if (next === index) return;
        const first = index < 0;
        const oldRot = Float32Array.from(rot), oldCount = count, oldZoom = zoom;

        index = next;
        def = attractors[index];
        measure(def);
        if (def.drift) def.drift(clock);
        count = Math.round(COUNTS[def.kind] * quality);
        hold = null;
        glare = 1;
        sinceRelease = 100;
        spinX = spinY = 0;
        zoom = zoomTo = 1;
        lure.idle = 10;
        lookFrom(def.view[0], def.view[1]);

        for (let i = 0; i < count; i++) place(i);

        if (first) {
            // Open with a loose shell of particles that falls into shape
            for (let i = 0; i < count; i++) {
                const a = Math.random() * 6.2832, z = Math.random() * 2 - 1;
                const r = 1.6 + Math.random(), flat = r * Math.sqrt(1 - z * z);
                shown.set([flat * Math.cos(a), flat * Math.sin(a), r * z, 0.5], i * 4);
            }
        } else {
            // Re-express what is on screen in the new camera, so nothing jumps
            // and every particle can travel from the old shape to the new one.
            const kept = Math.min(count, oldCount);
            for (let i = 0; i < kept; i++) {
                const h = i * 4;
                const x = shown[h] * oldZoom, y = shown[h + 1] * oldZoom, z = shown[h + 2] * oldZoom;
                const vx = oldRot[0] * x + oldRot[1] * y + oldRot[2] * z;
                const vy = oldRot[3] * x + oldRot[4] * y + oldRot[5] * z;
                const vz = oldRot[6] * x + oldRot[7] * y + oldRot[8] * z;
                for (let k = 0; k < 3; k++)
                    shown[h + k] = rot[k] * vx + rot[3 + k] * vy + rot[6 + k] * vz;
            }
            for (let i = kept; i < count; i++) {
                const twin = Math.floor(Math.random() * kept) * 4;
                shown.copyWithin(i * 4, twin, twin + 4);
            }
        }
        startMorph(calm.matches ? 0.5 : MORPH, calm.matches ? 0 : 0.5);
        snap = true;
        turned = 0;
        work = frames = since = 0;
        dispatchEvent(new CustomEvent('attractorchange', { detail: { index: index, def: def } }));
    }

    // Let the gathered particles go. They restart on the piece of attractor
    // nearest the finger, almost but not quite together, and the equations
    // pull them apart again: the butterfly effect.
    function scatter() {
        if (def.kind === 'flow' || !def.spawn) {
            const v = toView(hold.x, hold.y);
            const c = def.cloud, flip = def.flipY ? -1 : 1;
            const at = function (i) {
                return [0, 1, 2].map(function (k) {
                    return (c[i * 3 + k] - def.centre[k]) / def.radius * (k === 1 ? flip : 1);
                });
            };
            let best = 0, bestGap = Infinity;
            for (let i = 0; i < CLOUD; i++) {
                const p = at(i);
                const x = rot[0] * p[0] + rot[1] * p[1] + rot[2] * p[2] - v[0];
                const y = rot[3] * p[0] + rot[4] * p[1] + rot[5] * p[2] - v[1];
                const gap = x * x + y * y;
                if (gap < bestGap) { bestGap = gap; best = i; }
            }
            const b = at(best), near = [];
            for (let i = 0; i < CLOUD; i++) {
                const p = at(i);
                if (Math.hypot(p[0] - b[0], p[1] - b[1], p[2] - b[2]) < 0.14) near.push(i * 3);
            }
            for (let i = 0; i < count; i++) {
                const p = near[Math.floor(Math.random() * near.length)];
                const q = near[Math.floor(Math.random() * near.length)];
                const m = Math.random();
                for (let k = 0; k < 3; k++) sim[i * 3 + k] = c[p + k] + (c[q + k] - c[p + k]) * m;
            }
        }
        startMorph(calm.matches ? 0.4 : 0.8, 0.25);
        sinceRelease = 0;
    }

    canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); });
    canvas.addEventListener('webglcontextrestored', function () { location.reload(); });

    return {
        start: function (first) {
            show(first);
            requestAnimationFrame(function (now) { last = now; frame(now); });
        },
        show: show,
        next: function () { show(index + 1); },
        previous: function () { show(index - 1); },
        get index() { return index; },
        get kind() { return def.kind; },

        // Drag distances are in CSS pixels; one radius of drag is one radian
        drag: function (dx, dy) {
            const r = radiusPx() * Math.max(1, zoom);
            sinceTouch = 0; spinX = spinY = 0;
            turnBy(-dx / r, dy / r);
        },
        fling: function (vx, vy) {
            const r = radiusPx() * Math.max(1, zoom);
            sinceTouch = 0;
            spinX = Math.max(-5, Math.min(5, -vx / r));
            spinY = Math.max(-5, Math.min(5, vy / r));
        },
        stop: function () { spinX = spinY = 0; sinceTouch = 0; },
        zoomBy: function (factor) {
            zoomTo = Math.min(6, Math.max(0.45, zoomTo * factor));
            sinceTouch = 0;
        },

        gather: function (x, y) { hold = { x: x, y: y }; spinX = spinY = 0; },
        release: function () {
            if (!hold) return;
            scatter();
            hold = null;
            sinceTouch = 0;
        },
        get gathering() { return !!hold; },

        lure: function (x, y) {
            const v = toView(x, y);
            lure.tx = v[0]; lure.ty = v[1]; lure.idle = 0;
        }
    };
})();
