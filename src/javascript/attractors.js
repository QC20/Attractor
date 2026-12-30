/**
 * The attractors, in the order visitors see them.
 *
 * Nothing here sets a zoom or a speed. The engine measures every attractor
 * when it is first shown, then frames it and paces it to match the others,
 * so a new entry only needs its equations.
 *
 *   kind     'flow'  : differential equations; particles glide along them
 *            'map'   : a formula applied over and over; points build a shape
 *            'swarm' : particles pulled towards the visitor's finger or mouse
 *   colors   [slow, fast] for flows, [near, far side of the shape] for maps
 *   seed     a starting point that leads onto the attractor
 *   step     largest time step that keeps a flow accurate
 *   view     [turn, tilt] the piece opens at, in radians
 *   upright  true when the attractor stands along its z axis
 *   fit      optional, larger than 1 to fill more of the screen
 *   credit   shown on the page when a piece is based on someone's sketch
 */

const attractors = [

    {
        id: 'thomas',
        name: 'Thomas Attractor',
        kind: 'flow',
        colors: [[0.30, 0.50, 1.0], [0.55, 0.90, 1.0]],
        seed: [1.1, 1.1, -0.01],
        step: 0.08,
        view: [-0.95, -0.615],
        flow: function (x, y, z, out) {
            const b = 0.208186;
            out[0] = Math.sin(y) - b * x;
            out[1] = Math.sin(z) - b * y;
            out[2] = Math.sin(x) - b * z;
        }
    },

    {
        id: 'lorenz',
        name: 'Lorenz Attractor',
        kind: 'flow',
        colors: [[1.0, 0.38, 0.14], [1.0, 0.78, 0.35]],
        seed: [1, 1, 20],
        step: 0.01,
        view: [1.25, 0.25],
        upright: true,
        flow: function (x, y, z, out) {
            out[0] = 10 * (y - x);
            out[1] = x * (28 - z) - y;
            out[2] = x * y - (8 / 3) * z;
        }
    },

    {
        id: 'sprott',
        name: 'Sprott Attractor',
        kind: 'flow',
        colors: [[0.10, 0.62, 0.72], [1.0, 0.55, 0.42]],
        seed: [0.63, 0.47, -0.54],
        step: 0.03,
        view: [0.9, 0.4],
        flow: function (x, y, z, out) {
            out[0] = y + 2.07 * x * y + x * z;
            out[1] = 1 - 1.79 * x * x + y * z;
            out[2] = x - x * x - y * y;
        }
    },

    {
        id: 'halvorsen',
        name: 'Halvorsen Attractor',
        kind: 'flow',
        colors: [[0.45, 0.26, 1.0], [0.95, 0.50, 1.0]],
        seed: [-1.48, -1.51, 2.04],
        step: 0.006,
        view: [-0.95, -0.615],
        flow: function (x, y, z, out) {
            const a = 1.4;
            out[0] = -a * x - 4 * y - 4 * z - y * y;
            out[1] = -a * y - 4 * z - 4 * x - z * z;
            out[2] = -a * z - 4 * x - 4 * y - x * x;
        }
    },

    {
        id: 'de-jong',
        name: 'Peter de Jong Attractor',
        kind: 'map',
        colors: [[0.95, 0.30, 0.42], [0.98, 0.72, 0.50]],
        seed: [0.1, 0.1],
        view: [0.25, 0.25],
        map: function (x, y, z, out) {
            out[0] = Math.sin(1.4 * y) - Math.cos(-2.3 * x);
            out[1] = Math.sin(2.4 * x) - Math.cos(-2.1 * y);
            out[2] = x; // the previous step, used as depth
        }
    },

    {
        id: 'aizawa',
        name: 'Aizawa Attractor',
        kind: 'flow',
        colors: [[0.85, 0.62, 0.15], [1.0, 0.92, 0.60]],
        seed: [0.1, 0, 0],
        step: 0.02,
        view: [-0.7, 0.5],
        upright: true,
        flow: function (x, y, z, out) {
            const a = 0.95, b = 0.7, c = 0.6, d = 3.5, e = 0.25, f = 0.1;
            out[0] = (z - b) * x - d * y;
            out[1] = d * x + (z - b) * y;
            out[2] = c + a * z - (z * z * z) / 3 -
                (x * x + y * y) * (1 + e * z) + f * z * x * x * x;
        }
    },

    {
        id: 'chen-lee',
        name: 'Chen\u2013Lee Attractor',
        kind: 'flow',
        colors: [[0.20, 0.72, 0.62], [0.80, 1.0, 0.62]],
        seed: [1, 0, 4.5],
        step: 0.01,
        view: [-0.45, -0.35],
        fit: 1.2,
        credit: {
            by: 'sequelaen',
            url: 'https://openprocessing.org/@u169809/693631'
        },
        flow: function (x, y, z, out) {
            out[0] = 5 * x - y * z;
            out[1] = -10 * y + x * z;
            out[2] = -0.38 * z + x * y / 3;
        }
    },

    {
        id: 'attractor-0',
        name: 'Attractor 0',
        kind: 'swarm',
        colors: [[0.62, 0.70, 0.85], [1.0, 0.96, 0.88]],
        view: [0, 0],
        credit: {
            by: 'Lucas Collet and Masaki Yamabe',
            url: 'https://openprocessing.org/@u188224/891122'
        }
    },

    {
        id: 'rossler',
        name: 'R\u00f6ssler Attractor',
        kind: 'flow',
        colors: [[1.0, 0.22, 0.50], [1.0, 0.66, 0.72]],
        seed: [1, 1, 0],
        step: 0.03,
        view: [-0.2, 0.35],
        upright: true,
        flow: function (x, y, z, out) {
            out[0] = -y - z;
            out[1] = x + 0.2 * y;
            out[2] = 0.2 + z * (x - 5.7);
        }
    },

    {
        id: 'quartic',
        name: 'Quartic Attractor',
        kind: 'map',
        colors: [[0.55, 0.78, 1.0], [1.0, 0.86, 0.66]],
        seed: [-0.5, 0.1],
        view: [0, 0],
        fit: 1.25,
        credit: {
            by: 'sequelaen',
            url: 'https://openprocessing.org/@u169809/690412'
        },
        // Clint Sprott's notation: thirty letters, one per coefficient,
        // A = -1.2 up to Y = 1.2 in steps of 0.1.
        coefficients: Array.from('FUXRRRUIRDYKDUBPHHOMOBRIRBINCS', function (letter) {
            return (letter.charCodeAt(0) - 77) / 10;
        }),
        flipY: true,
        map: function (x, y, z, out) {
            const a = this.coefficients;
            const x2 = x * x, x3 = x2 * x, x4 = x3 * x;
            const y2 = y * y, y3 = y2 * y, y4 = y3 * y;
            for (let i = 0, k = 0; i < 2; i++, k += 15) {
                out[i] = a[k] + a[k + 1] * x + a[k + 2] * x2 + a[k + 3] * x3 +
                    a[k + 4] * x4 + a[k + 5] * x3 * y + a[k + 6] * x2 * y +
                    a[k + 7] * x2 * y2 + a[k + 8] * x * y + a[k + 9] * x * y2 +
                    a[k + 10] * x * y3 + a[k + 11] * y + a[k + 12] * y2 +
                    a[k + 13] * y3 + a[k + 14] * y4;
            }
            out[2] = x; // the previous step, used as depth
        }
    },

    {
        id: 'dadras',
        name: 'Dadras Attractor',
        kind: 'flow',
        colors: [[0.12, 0.72, 0.85], [0.55, 1.0, 0.85]],
        seed: [1.1, 2.1, -2],
        step: 0.015,
        view: [-0.15, 0.25],
        flow: function (x, y, z, out) {
            out[0] = y - 3 * x + 2.7 * y * z;
            out[1] = 1.7 * y - x * z + z;
            out[2] = 2 * x * y - 9 * z;
        }
    },

    {
        id: 'chen',
        name: 'Chen Attractor',
        kind: 'flow',
        colors: [[0.16, 0.90, 0.42], [0.75, 1.0, 0.45]],
        seed: [-0.1, 0.5, 20],
        step: 0.003,
        view: [1.25, 0.3],
        upright: true,
        flow: function (x, y, z, out) {
            const a = 40, b = 3, c = 28;
            out[0] = a * (y - x);
            out[1] = (c - a) * x - x * z + c * y;
            out[2] = x * y - b * z;
        }
    },

    {
        id: 'henon',
        name: 'H\u00e9non Phase Portrait',
        kind: 'map',
        colors: [[0.42, 0.95, 0.80], [0.60, 0.45, 1.0]],
        view: [0.1, 0.4],
        credit: {
            by: 'JimmyLee and Ale Gonz\u00e1lez',
            url: 'https://openprocessing.org/@u94122/441958'
        },
        // Every orbit keeps its own height, so the flat portrait opens into a
        // bowl when it is turned. Orbits are replaced after a while because
        // the angle drifts, which opens and closes the islands.
        lifetime: 260,
        drift: function (seconds) {
            const angle = 1.445 - 0.135 * Math.cos(seconds * 2 * Math.PI / 90);
            this.cos = Math.cos(angle);
            this.sin = Math.sin(angle);
        },
        spawn: function (out) {
            const r = 0.06 + 0.86 * Math.sqrt(Math.random());
            out[0] = r;
            out[1] = r * 0.35;
            out[2] = r * r * 1.1;
        },
        escaped: function (x, y) {
            return x * x + y * y > 1.6;
        },
        map: function (x, y, z, out) {
            const t = y - x * x;
            out[0] = x * this.cos - t * this.sin;
            out[1] = x * this.sin + t * this.cos;
            out[2] = z;
        }
    }

];
