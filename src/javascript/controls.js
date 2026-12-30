/**
 * Everything a visitor can do.
 *
 *                 touch                          mouse and keyboard
 *   turn          drag                           drag
 *   zoom          pinch                          scroll, or pinch a trackpad
 *   gather        hold, then let go              press and hold, then let go
 *   next          double-tap                     space, right arrow, double-click
 *   back          double-tap the left side       left arrow, shift + space
 *   browse        arrows and dots at the bottom of the screen, on every device
 *
 * The page never guesses the device from its name. It reacts to what is being
 * used right now, so an iPad with a keyboard or a laptop with a touchscreen
 * gets the right hints too.
 */

if (engine) (function () {

    const TAP_TIME = 260;       // ms: anything longer is not a tap
    const DOUBLE_TIME = 340;    // ms between lifting off and touching down again
    const HOLD_TIME = 380;      // ms before a still finger starts gathering
    const SLOP = 9;             // px a finger may wobble and still count as still
    const BACK_ZONE = 0.3;      // left share of the screen where a double-tap goes back

    const stage = document.getElementById('stage');
    const picker = document.getElementById('picker');
    const nameEl = document.getElementById('attractor-name');
    const credit = document.getElementById('credit');
    const flash = document.getElementById('flash');
    const page = document.body.classList;

    // ── Hints ──────────────────────────────────────────────────────
    // One short line at a time. A hint disappears for good once the visitor
    // has done the thing, and all of them stop after two rounds.

    const hintEl = document.getElementById('hint');
    const HINTS = {
        touch: {
            turn: 'Drag to turn it',
            gather: 'Hold to gather the particles, then let go',
            next: 'Double-tap for the next one',
            back: 'Double-tap the left side to go back',
            zoom: 'Pinch to zoom',
            lure: 'Move your finger, the particles follow'
        },
        mouse: {
            turn: 'Drag to turn it',
            gather: 'Press and hold to gather the particles, then let go',
            next: 'Press space for the next one',
            back: 'Left arrow goes back',
            zoom: 'Scroll to zoom',
            lure: 'Move the mouse, the particles follow'
        }
    };
    const ORDER = ['turn', 'gather', 'next', 'zoom', 'back'];
    const done = {}, shownTimes = {};
    let input = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    let hint = null, hintTimer = 0;

    function nextHint() {
        clearTimeout(hintTimer);
        const waiting = (engine.kind === 'swarm' ? ['lure', 'next'] : ORDER).filter(function (key) {
            return !done[key] && (shownTimes[key] || 0) < 2;
        }).sort(function (a, b) { return (shownTimes[a] || 0) - (shownTimes[b] || 0); });
        hint = waiting[0] || null;
        if (!hint) {
            hintEl.classList.remove('visible');
            return;
        }
        shownTimes[hint] = (shownTimes[hint] || 0) + 1;
        hintEl.textContent = HINTS[input][hint];
        hintEl.classList.add('visible');
        hintTimer = setTimeout(fadeHint, 6000);
    }

    function fadeHint() {
        clearTimeout(hintTimer);
        hintEl.classList.remove('visible');
        hintTimer = setTimeout(nextHint, 1100);
    }

    function did(key) {
        if (done[key]) return;
        done[key] = true;
        if (hint === key) fadeHint();
    }

    function using(kind) {
        if (kind === input) return;
        input = kind;
        if (hint) hintEl.textContent = HINTS[input][hint];
    }

    // ── Moving between attractors ──────────────────────────────────

    function step(direction) {
        did(direction > 0 ? 'next' : 'back');
        direction > 0 ? engine.next() : engine.previous();
    }

    function fromAddress() {
        const id = location.hash.slice(1);
        return attractors.findIndex(function (a) { return a.id === id; });
    }

    addEventListener('attractorchange', function (e) {
        const def = e.detail.def;
        nameEl.textContent = def.name;
        document.title = def.name + ' \u00b7 Strange Attractors';
        document.documentElement.style.setProperty('--accent', def.colors[0].map(function (c) {
            return Math.round(255 * (0.25 + 0.75 * c));
        }).join(','));
        picker.value = e.detail.index;
        picker.setAttribute('aria-valuetext', def.name);
        page.toggle('swarm', def.kind === 'swarm');

        credit.hidden = !def.credit;
        if (def.credit) {
            const link = credit.querySelector('a');
            link.textContent = def.credit.by;
            link.href = def.credit.url;
        }

        // The address always points at what is on screen, ready to be shared
        try { history.replaceState(null, '', '#' + def.id); } catch (err) { /* local files */ }

        if (def.kind === 'swarm' && !done.lure) { shownTimes.lure = 0; nextHint(); }
        else if (hint === 'lure') fadeHint();
    });

    addEventListener('hashchange', function () {
        const index = fromAddress();
        if (index >= 0) engine.show(index);
    });

    [['next', 1], ['previous', -1]].forEach(function (button) {
        document.getElementById(button[0]).addEventListener('click', function (e) {
            step(button[1]);
            // After a click, space should mean "next" again, not this button
            if (e.detail > 0) this.blur();
        });
    });

    // Dragging along the dots names each attractor at once, but only loads
    // the one the visitor settles on.
    let pickTimer = 0;
    picker.max = attractors.length - 1;
    document.documentElement.style.setProperty('--count', attractors.length);
    picker.addEventListener('input', function () {
        const index = +picker.value;
        nameEl.textContent = attractors[index].name;
        picker.setAttribute('aria-valuetext', attractors[index].name);
        clearTimeout(pickTimer);
        pickTimer = setTimeout(function () { engine.show(index); }, 130);
        wake();
    });

    // ── Fingers and mouse ──────────────────────────────────────────

    const pointers = new Map();
    let mode = null;            // 'press' | 'turn' | 'gather' | 'pinch' | 'lure'
    let holdTimer = 0, pinch = 0;
    let lastTap = { time: -Infinity, x: 0, y: 0 };
    let speed = { x: 0, y: 0, time: 0 };

    function spread() {
        const p = Array.from(pointers.values());
        return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
    }

    stage.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        using(e.pointerType === 'mouse' ? 'mouse' : 'touch');
        wake();
        if (document.activeElement) document.activeElement.blur();
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }
        pointers.set(e.pointerId, {
            x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, time: e.timeStamp
        });
        clearTimeout(holdTimer);

        if (pointers.size === 2) {
            engine.release();
            engine.stop();
            mode = 'pinch';
            pinch = spread();
            lastTap.time = -Infinity;
            return;
        }
        if (pointers.size > 2) return;

        engine.stop();
        mode = 'press';
        speed = { x: 0, y: 0, time: e.timeStamp };
        if (engine.kind === 'swarm') {
            engine.lure(e.clientX, e.clientY);
            return;
        }
        const x = e.clientX, y = e.clientY;
        holdTimer = setTimeout(function () {
            if (mode !== 'press') return;
            mode = 'gather';
            engine.gather(x, y);
        }, HOLD_TIME);
    });

    stage.addEventListener('pointermove', function (e) {
        const p = pointers.get(e.pointerId);
        if (!p) {
            if (e.pointerType === 'mouse' && engine.kind === 'swarm') {
                engine.lure(e.clientX, e.clientY);
                did('lure');
            }
            wake();
            return;
        }
        const dx = e.clientX - p.x, dy = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;

        if (mode === 'pinch' && pointers.size === 2) {
            const now = spread();
            if (pinch > 0 && now > 0) engine.zoomBy(now / pinch);
            if (Math.abs(now - pinch) > 1) did('zoom');
            pinch = now;
            return;
        }
        if (mode === 'gather') {
            engine.gather(p.x, p.y);
            return;
        }
        if (mode === 'press' && Math.hypot(p.x - p.startX, p.y - p.startY) > SLOP) {
            clearTimeout(holdTimer);
            mode = engine.kind === 'swarm' ? 'lure' : 'turn';
            did(mode);
            page.add('turning');
        }
        if (engine.kind === 'swarm') {
            engine.lure(p.x, p.y);
        } else if (mode === 'turn') {
            engine.drag(dx, dy);
            const gap = Math.max(1, e.timeStamp - speed.time) / 1000;
            const blend = Math.min(1, gap * 14);
            speed.x += (dx / gap - speed.x) * blend;
            speed.y += (dy / gap - speed.y) * blend;
            speed.time = e.timeStamp;
        }
    });

    function lift(e) {
        const p = pointers.get(e.pointerId);
        if (!p) return;
        pointers.delete(e.pointerId);
        clearTimeout(holdTimer);

        if (mode === 'pinch') {
            // The finger that stays down carries on turning, without a jump
            mode = pointers.size === 1 ? 'turn' : pointers.size ? 'pinch' : null;
            speed = { x: 0, y: 0, time: e.timeStamp };
            if (pointers.size === 2) pinch = spread();
            return;
        }
        if (pointers.size) return;

        const was = mode;
        mode = null;
        page.remove('turning');

        if (was === 'gather') {
            engine.release();
            did('gather');
        } else if (was === 'turn') {
            if (e.type === 'pointerup' && e.timeStamp - speed.time < 100) engine.fling(speed.x, speed.y);
        } else if (was === 'press' && e.type === 'pointerup' && e.timeStamp - p.time < TAP_TIME) {
            tap(e, p.time);
        }
    }
    stage.addEventListener('pointerup', lift);
    stage.addEventListener('pointercancel', lift);

    function tap(e, touchedDown) {
        const double = touchedDown - lastTap.time < DOUBLE_TIME &&
            Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 50;
        lastTap = { time: double ? -Infinity : e.timeStamp, x: e.clientX, y: e.clientY };
        if (!double) return;
        const back = e.clientX < innerWidth * BACK_ZONE;
        flash.style.left = e.clientX + 'px';
        flash.style.top = e.clientY + 'px';
        flash.className = back ? 'back' : '';
        void flash.offsetWidth;     // restart the animation
        flash.classList.add('go');
        step(back ? -1 : 1);
    }

    // Safari would otherwise zoom the page, select text or show a menu
    ['touchstart', 'touchmove'].forEach(function (type) {
        stage.addEventListener(type, function (e) { e.preventDefault(); }, { passive: false });
    });
    ['gesturestart', 'gesturechange'].forEach(function (type) {
        document.addEventListener(type, function (e) { e.preventDefault(); }, { passive: false });
    });
    stage.addEventListener('contextmenu', function (e) {
        if (input === 'touch') e.preventDefault();
    });

    addEventListener('wheel', function (e) {
        e.preventDefault();
        // Mice send big steps, trackpads many small ones; treat them alike
        const unit = e.deltaMode === 1 ? 16 : 1;
        const amount = Math.max(-60, Math.min(60, e.deltaY * unit));
        engine.zoomBy(Math.exp(-amount * (e.ctrlKey ? 0.012 : 0.0022)));
        did('zoom');
        wake();
    }, { passive: false });

    // ── Keyboard ───────────────────────────────────────────────────

    addEventListener('keydown', function (e) {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const onControl = e.target.closest && e.target.closest('button, a, input');
        const arrow = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0;
        if (arrow && e.target !== picker) {
            e.preventDefault();
            step(arrow);
        } else if (e.code === 'Space' && (!onControl || e.target === picker)) {
            e.preventDefault();
            if (!e.repeat) step(e.shiftKey ? -1 : 1);
        }
        wake();
    });

    // ── Step back when nobody is touching anything ─────────────────

    let restTimer = 0;
    function wake() {
        page.remove('resting');
        clearTimeout(restTimer);
        restTimer = setTimeout(function () { page.add('resting'); }, 5000);
    }

    addEventListener('blur', function () {
        clearTimeout(holdTimer);
        engine.release();
        pointers.clear();
        mode = null;
        page.remove('turning');
    });

    engine.start(Math.max(0, fromAddress()));
    wake();
    hintTimer = setTimeout(nextHint, 1800);
})();
