// Motion helpers for the T3Projects launch video. Everything is a Web Animation at an absolute
// time in video seconds (the story's timeline is the identity), so capture.mjs can seek it.
window.FX = (() => {
  const SPRING = "linear(0, .25 7%, .7 16%, 1.03 28%, 1.08 34%, 1.04 44%, .99 58%, 1)";
  const OUT = "cubic-bezier(.16,1,.3,1)";
  const INOUT = "cubic-bezier(.7,0,.2,1)";
  const anim = (el, keys, { at = 0, dur = 0.4, ease = OUT, fill = "both" } = {}) =>
    el.animate(keys, { delay: at * 1000, duration: dur * 1000, easing: ease, fill });

  // Deterministic PRNG for the sky texture.
  const rng = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // A dithered pixel field in the app's blues, drawn once into a static image.
  const sky = (el, { w = 2000, h = 1200, seed = 7 } = {}) => {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    const r = rng(seed);
    const blobs = [
      [0.2, 0.3, 380, [52, 107, 241], 0.7],
      [0.8, 0.16, 330, [110, 155, 251], 0.42],
      [0.64, 0.78, 460, [36, 72, 190], 0.6],
      [0.1, 0.9, 300, [70, 120, 255], 0.35],
      [0.46, 0.52, 260, [52, 107, 241], 0.22],
    ];
    const density = (x, y) =>
      blobs.reduce((acc, [bx, by, rad, , a]) => {
        const d = Math.hypot(x - bx * w, y - by * h) / rad;
        return acc + a * Math.exp(-d * d * 2.2);
      }, 0);
    // Large-scale cloudiness so the field is patchy, not uniform.
    const cloud = (x, y) =>
      0.5 +
      0.25 * Math.sin(x / 97 + Math.sin(y / 61)) +
      0.25 * Math.sin(y / 83 + Math.cos(x / 131));
    const cell = 6;
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const d = density(x, y) * cloud(x, y);
        const v = d * (0.35 + r() * 1.1) - 0.12;
        if (v <= 0.03) continue;
        const [, , , col] = blobs[Math.floor(r() * blobs.length)];
        g.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${Math.min(0.7, v)})`;
        g.fillRect(x, y, cell - 1, cell - 1);
      }
    }
    // Stars.
    for (let i = 0; i < 320; i++) {
      g.fillStyle = `rgba(210,225,255,${0.2 + r() * 0.65})`;
      const s = r() < 0.12 ? 2 : 1;
      g.fillRect(Math.floor(r() * w), Math.floor(r() * h), s, s);
    }
    el.style.backgroundImage = `url(${c.toDataURL()})`;
    el.style.backgroundSize = `${w}px ${h}px`;
  };

  // Big extruded words: one span per letter so each can flip in on its own.
  const words = (layer, text, { size = 150, accent = [], y = 0, cls = "" } = {}) => {
    const block = document.createElement("div");
    block.className = `kw ${cls}`;
    block.style.fontSize = `${size}px`;
    block.style.top = `${y}px`;
    const letters = [];
    text.split("\n").forEach((line) => {
      const row = document.createElement("div");
      row.className = "kw-line";
      line.split(" ").forEach((word, wi, all) => {
        const w = document.createElement("span");
        w.className = "kw-word" + (accent.includes(word.replace(/[.,?!]/g, "")) ? " accent" : "");
        for (const ch of word) {
          const l = document.createElement("span");
          l.className = "kw-l";
          l.dataset.c = ch;
          l.textContent = ch;
          w.append(l);
          letters.push(l);
        }
        row.append(w);
        if (wi < all.length - 1) row.append(document.createTextNode(" "));
      });
      block.append(row);
    });
    layer.append(block);
    return { block, letters };
  };

  // Letters flip up out of the floor, one after another.
  const flipIn = (w, at, { step = 0.028, dur = 0.55, from = 1 } = {}) =>
    w.letters.forEach((l, i) =>
      anim(
        l,
        [
          {
            opacity: 0,
            transform: `perspective(700px) translateY(${0.35 * from}em) translateZ(-${200 * from}px) rotateX(${-95 * from}deg)`,
            filter: "blur(8px)",
          },
          { opacity: 1, offset: 0.35, filter: "blur(0px)" },
          { opacity: 1, transform: "none", filter: "blur(0px)" },
        ],
        { at: at + i * step, dur, ease: SPRING },
      ),
    );
  // Whole block slams in from the camera.
  const slam = (w, at, { dur = 0.32 } = {}) =>
    anim(
      w.block,
      [
        { opacity: 0, transform: "scale(2.6)", filter: "blur(14px)" },
        { opacity: 1, offset: 0.6, filter: "blur(0px)" },
        { opacity: 1, transform: "scale(1)", filter: "blur(0px)" },
      ],
      { at: at - 0.08, dur, ease: "cubic-bezier(.2,.9,.25,1)" },
    );
  // Exit: the block rushes past the camera.
  const flyOut = (w, at, { dur = 0.3 } = {}) =>
    anim(
      w.block,
      [
        { opacity: 1, transform: "scale(1)", filter: "blur(0px)" },
        { opacity: 0, transform: "scale(1.9)", filter: "blur(16px)" },
      ],
      { at, dur, ease: "cubic-bezier(.5,0,.9,.4)", fill: "forwards" },
    );
  const dropOut = (w, at, { dur = 0.35 } = {}) =>
    w.letters.forEach((l, i) =>
      anim(
        l,
        [
          { opacity: 1, transform: "none" },
          {
            opacity: 0,
            transform: "perspective(700px) translateY(-0.3em) rotateX(80deg)",
          },
        ],
        { at: at + i * 0.012, dur, ease: "cubic-bezier(.5,0,.9,.4)", fill: "forwards" },
      ),
    );

  // A glass card holding a 2× shot of a real app element.
  const card = (parent, src, { x, y, w, cls = "" }) => {
    const el = document.createElement("div");
    el.className = `glass ${cls}`;
    Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px` });
    const img = document.createElement("img");
    img.src = src;
    el.append(img);
    parent.append(el);
    return el;
  };

  // Camera on .world: centres world point (x, y) at screen (800, cy), tilted and scaled.
  const camT = ({ x = 800, y = 450, s = 1, rx = 0, ry = 0, rz = 0, z = 0, cy = 450, cx = 800 }) =>
    `translate3d(${cx}px, ${cy}px, ${z}px) rotateX(${rx}deg) rotateY(${ry}deg) rotateZ(${rz}deg) scale(${s}) translate(${-x}px, ${-y}px)`;
  const camera = (el, steps) => {
    const end = steps.at(-1).t;
    const keys = steps.map((st) => ({
      offset: st.t / end,
      transform: camT(st),
      easing: st.ease ?? INOUT,
    }));
    return el.animate(keys, { duration: end * 1000, fill: "both" });
  };

  return { anim, sky, words, flipIn, slam, flyOut, dropOut, card, camera, SPRING, OUT, INOUT };
})();
