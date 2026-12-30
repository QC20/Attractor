# Strange Attractors

Thirteen strange attractors, drawn live in the browser with WebGL. Each one is a small set of equations; thousands of particles follow them and trace out the shape. Turn them, zoom in, pull the particles together and let them go again.

No build step and no dependencies.

### Controls

| | Touch | Mouse and keyboard |
| --- | --- | --- |
| Turn | Drag | Drag |
| Zoom | Pinch | Scroll |
| Gather the particles, then let go | Press and hold | Press and hold |
| Next attractor | Double-tap | Space, → or double-click |
| Previous attractor | Double-tap on the left side | ← or Shift + Space |
| Jump to any attractor | Arrows and dots at the bottom | Arrows and dots at the bottom |

In Attractor 0 the particles follow your finger or pointer instead of turning.

Every attractor has its own link: add its id to the address, for example `index.html#lorenz`.

### The attractors

Thomas, Lorenz, Sprott, Halvorsen, Peter de Jong, Aizawa, Chen–Lee, Attractor 0, Rössler, Quartic, Dadras, Chen and the Hénon phase portrait.

Four of them are based on sketches from OpenProcessing, rewritten here from the underlying maths:

- [Chen–Lee](https://openprocessing.org/sketch/693631) by sequelaen
- [Quartic](https://openprocessing.org/sketch/690412) by sequelaen
- [Hénon phase portrait](https://openprocessing.org/sketch/441958) by JimmyLee, after Ale González
- [Attractor 0](https://openprocessing.org/sketch/891122) by Lucas Collet, after Masaki Yamabe

### Getting started

```sh
git clone https://github.com/QC20/Attractor.git
cd Attractor
```

Then open `index.html` in a browser that supports WebGL 2.

### Changing things

- `src/javascript/attractors.js` holds the equations, colours and opening angles. To add an attractor, add an entry to the list; its size, centre and speed are measured automatically.
- `src/javascript/sketch.js` moves and draws the particles. The settings at the top control the feel: `PACE` is the particle speed, `TRAIL` the length of the trails and `TURN` the idle rotation.
- `src/javascript/controls.js` handles touch, mouse and keyboard, and the hints on screen.

All motion is measured in seconds rather than frames, so it runs at the same speed on every screen.

### Contributing

Ideas and improvements are welcome. Open an issue or submit a pull request.

### License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
