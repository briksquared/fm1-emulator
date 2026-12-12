/* Customize panel for the FM-1 emulator fork: live colour skinning (via the wasm fm1_skin export)
   and a cut-out image "decal" you can stick on the machine. Loaded before main.js; main.js calls
   window.initCustomize(FM1) once the panel wasm is ready. No build step — pure DOM. */
(function () {
  "use strict";
  const SKIN_KEY = "fm1.skin";
  // Which device's page this is — picks the hardware-colourway group below.
  const DEVICE = document.documentElement.dataset.device === "smk37" ? "smk37" : "fm1";

  // --- colour helpers ---
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (r, g, b) => "#" + [r, g, b].map((v) => clamp(v).toString(16).padStart(2, "0")).join("");
  const parse = (h) => { h = (h || "#000000").replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  const dk = (h, f) => { const [r, g, b] = parse(h); return toHex(r * f, g * f, b * f); };
  const lt = (h, f) => { const [r, g, b] = parse(h); return toHex(r * f, g * f, b * f); };

  // one picker controls one "element" (may drive a gradient pair), keeping the panel's shading
  const CONTROLS = [
    { label: "Background",       get: (s) => s.room,        set: (c) => ({ room: c }) },
    { label: "Panel body",       get: (s) => s.body_top,    set: (c) => ({ body_top: c, body_bot: dk(c, 0.55) }) },
    { label: "Trays",            get: (s) => s.tray,        set: (c) => ({ tray: c }) },
    { label: "Screen bezel",     get: (s) => s.bezel_a,     set: (c) => ({ bezel_a: c, bezel_b: dk(c, 0.8) }) },
    { label: "Knob cap",         get: (s) => s.knob_cap_b,  set: (c) => ({ knob_cap_b: c, knob_cap_a: dk(c, 0.6) }) },
    { label: "Knob skirt",       get: (s) => s.knob_skirt_a,set: (c) => ({ knob_skirt_a: c, knob_skirt_b: lt(c, 1.5) }) },
    { label: "Knob glow",        get: (s) => s.knob_glow,   set: (c) => ({ knob_glow: c }) },
    { label: "Keys",             get: (s) => s.key_top,     set: (c) => ({ key_top: c, key_bot: dk(c, 0.7) }) },
    { label: "Key ridge",        get: (s) => s.key_line,    set: (c) => ({ key_line: c }) },
    { label: "Key light",        get: (s) => s.key_lit,     set: (c) => ({ key_lit: c }) },
    { label: "Buttons",          get: (s) => s.btn_top,     set: (c) => ({ btn_top: c, btn_bot: dk(c, 0.7) }) },
    { label: "Button text",      get: (s) => s.btn_ink,     set: (c) => ({ btn_ink: c }) },
    { label: "PLAY / REC",       get: (s) => s.green,       set: (c) => ({ green: c }) },
    { label: "Labels",           get: (s) => s.silk,        set: (c) => ({ silk: c }) },
  ];

  // a white/cream body shell (the FM-1's white colorways), shared by the White/* presets
  const WHITE = { room: "#161514", body_top: "#e4e1d7", body_bot: "#c6c1b3", tray: "#d2cdbf", silk: "#2a2824",
    btn_top: "#eeeae0", btn_bot: "#d6d1c4", btn_ink: "#4a4840", knob_skirt_a: "#c6c1b3", knob_skirt_b: "#e4e1d7",
    knob_cap_a: "#d6d1c4", knob_cap_b: "#f2efe6", bezel_a: "#2a2824", bezel_b: "#1a1917" };

  const PRESETS = {
    // --- the real FM-1 hardware colorways (black or white body + coloured rubber keys) ---
    "FM-1 Black": { body_top: "#141414", key_top: "#2a2a2c", key_bot: "#161617", key_line: "#4a4a4e", key_lit: "#9aa0a8", amber: "#9aa0a8", knob_glow: "#6a6e76", silk: "#9c9a94" },
    "FM-1 Orange": { body_top: "#141414", key_top: "#f26322", key_bot: "#a83e12", key_line: "#ff9a56", key_lit: "#ffd8bf", amber: "#f26322", knob_glow: "#f26322" },
    "FM-1 Green": { body_top: "#141414", key_top: "#78b73a", key_bot: "#4a7420", key_line: "#a2db6a", key_lit: "#e2f6c8", amber: "#78b73a", knob_glow: "#78b73a", green: "#78b73a" },
    "FM-1 Navy": { body_top: "#141414", key_top: "#2f5fbf", key_bot: "#1a3a7a", key_line: "#6a92e0", key_lit: "#cddcff", amber: "#4a86ff", knob_glow: "#2f5fbf" },
    "FM-1 Purple": { body_top: "#141414", key_top: "#7a52c7", key_bot: "#4c2f8a", key_line: "#a888e4", key_lit: "#e4d8ff", amber: "#7a52c7", knob_glow: "#7a52c7" },
    "FM-1 Grey": { body_top: "#141414", key_top: "#8a8f98", key_bot: "#565a62", key_line: "#b4b9c2", key_lit: "#e8ebf0", amber: "#b4b9c2", knob_glow: "#8a8f98" },
    "FM-1 Brown": { body_top: "#141414", key_top: "#9c6b3f", key_bot: "#654224", key_line: "#c89a6a", key_lit: "#f0dcc2", amber: "#c89a6a", knob_glow: "#9c6b3f" },
    "FM-1 Pink": { body_top: "#141414", key_top: "#e85a9b", key_bot: "#a82f68", key_line: "#ff8ec0", key_lit: "#ffd6ea", amber: "#e85a9b", knob_glow: "#e85a9b" },
    "FM-1 White / Green": { ...WHITE, key_top: "#78b73a", key_bot: "#4a7420", key_line: "#a2db6a", key_lit: "#eaf8d6", amber: "#4a7420", knob_glow: "#78b73a" },
    "FM-1 White / Grey": { ...WHITE, key_top: "#8a8f98", key_bot: "#565a62", key_line: "#b4b9c2", key_lit: "#eef1f5", amber: "#565a62", knob_glow: "#8a8f98" },
    "FM-1 White / Blue": { ...WHITE, key_top: "#2f5fbf", key_bot: "#1a3a7a", key_line: "#6a92e0", key_lit: "#dde8ff", amber: "#1a3a7a", knob_glow: "#2f5fbf" },
    // --- the SMK-37's real factory colourways, verified against live M-VAVE listings on
    //     AliExpress (Dec 2026): Black, White, the Grey-Orange "color edition" (grey chassis +
    //     orange keys — the hero look), and Red. key_top drives the on-screen keybed too, so Black
    //     reads black-on-black and Grey-Orange gets its orange keys; a skin that leaves key_top at
    //     the stock grey keeps the default white piano keys (so Red stays red body + white keys). ---
    "SMK-37 Black": { body_top: "#141414", body_bot: "#0a0a0a", tray: "#101010", silk: "#9a9a9a", key_top: "#141414", key_bot: "#070707", key_line: "#2e2e2e", key_lit: "#e8e8e8", amber: "#d8d8d8", knob_glow: "#d8d8d8" },
    "SMK-37 White": { ...WHITE, key_top: "#efece4", key_bot: "#d8d4c8", key_line: "#b4b0a4", key_lit: "#ffffff", amber: "#4a4840", knob_glow: "#8a8680" },
    "SMK-37 Grey-Orange": { body_top: "#6e7278", body_bot: "#45484d", tray: "#5a5d62", silk: "#201a14", btn_top: "#7a7e84", btn_bot: "#55585d", btn_ink: "#201a14", key_top: "#f26a1f", key_bot: "#b2460f", key_line: "#ff9a56", key_lit: "#ffd8bf", knob_skirt_a: "#45484d", knob_skirt_b: "#6e7278", knob_cap_a: "#55585d", knob_cap_b: "#82868c", knob_glow: "#f26a1f", amber: "#f26a1f", bezel_a: "#2a2a2e", bezel_b: "#161619" },
    "SMK-37 Red": { body_top: "#9a1f24", body_bot: "#5e1216", tray: "#7a181c", amber: "#ff6a6a", knob_glow: "#d24a4a" },
    // --- the house looks (default public skin is anthracite / mono; orange stays optional) ---
    "Anthracite keys": { body_top: "#141414", key_top: "#3a3a3a", key_bot: "#1c1c1c", key_line: "#6e6e6e", key_lit: "#e8e8e8", amber: "#d8d8d8", knob_glow: "#d8d8d8" },
    "Electro Orange": { body_top: "#141414", key_top: "#fa5400", key_bot: "#b23c00", key_line: "#ff8a3a", key_lit: "#ffd0a0", amber: "#fa5400", knob_glow: "#fa5400", green: "#62d36e" },
    "Blackout": { room: "#000000", body_top: "#0c0c0c", body_bot: "#050505", tray: "#0a0a0a", key_top: "#2a2826", key_bot: "#161514", key_line: "#4a443e", key_lit: "#e8e8e8", amber: "#d0d0d0", knob_glow: "#d0d0d0" },
    // --- neon / synth ---
    "Nike Volt": { body_top: "#101210", key_top: "#d7ff2e", key_bot: "#8aa800", key_line: "#e9ff7a", key_lit: "#f6ffcf", amber: "#d7ff2e", knob_glow: "#d7ff2e", green: "#d7ff2e" },
    "Miami": { room: "#07090e", body_top: "#121318", body_bot: "#0a0b0f", key_top: "#ff2d95", key_bot: "#a0186a", key_line: "#ff7ac0", key_lit: "#ffd0ea", amber: "#22e0d6", knob_glow: "#ff2d95", green: "#22e0d6", bezel_a: "#0a0f14", bezel_b: "#070b0f" },
    "Vaporwave": { body_top: "#141018", key_top: "#b06cff", key_bot: "#6a2fb0", key_line: "#d0a8ff", key_lit: "#ecdcff", amber: "#52e0ff", knob_glow: "#b06cff", green: "#52e0ff" },
    "Sunset": { body_top: "#140e10", key_top: "#ff5e3a", key_bot: "#c21a6b", key_line: "#ff9a6a", key_lit: "#ffd9c0", amber: "#ff5e3a", knob_glow: "#ff3a7a" },
    "Infrared": { room: "#000000", body_top: "#0a0a0a", body_bot: "#040404", tray: "#080808", key_top: "#1c1a1a", key_bot: "#0f0e0e", key_line: "#3a2a2a", key_lit: "#ff2a2a", amber: "#ff2a2a", knob_glow: "#ff2a2a", green: "#ff2a2a" },
    // --- jewel tones ---
    "Crimson": { body_top: "#140e0f", key_top: "#e01e32", key_bot: "#8a0f1e", key_line: "#ff5a6a", key_lit: "#ffc9cf", amber: "#e01e32", knob_glow: "#e01e32" },
    "Cobalt": { body_top: "#0d1016", key_top: "#2f6bff", key_bot: "#163a9a", key_line: "#6f9aff", key_lit: "#cfddff", amber: "#2f6bff", knob_glow: "#2f6bff" },
    "Emerald": { body_top: "#0c130f", key_top: "#10b981", key_bot: "#0a6e4e", key_line: "#4fe0b0", key_lit: "#c9fff0", amber: "#10b981", knob_glow: "#10b981", green: "#10b981" },
    "Lagoon": { body_top: "#0b1315", key_top: "#0fb6c4", key_bot: "#0a6e78", key_line: "#4fe0ea", key_lit: "#c9fbff", amber: "#0fb6c4", knob_glow: "#0fb6c4" },
    "Amethyst": { body_top: "#110e16", key_top: "#9b5cff", key_bot: "#5e2fb0", key_line: "#c4a0ff", key_lit: "#ecdcff", amber: "#9b5cff", knob_glow: "#9b5cff" },
    "Stealth Green": { body_top: "#101311", key_top: "#2a302b", key_bot: "#1a1f1b", key_line: "#4a524c", key_lit: "#62d36e", amber: "#62d36e", knob_glow: "#62d36e" },
    "Ice": { body_top: "#12161b", key_top: "#2a333c", key_bot: "#1a2129", key_line: "#4a5560", key_lit: "#6ec6ff", amber: "#6ec6ff", knob_glow: "#6ec6ff" },
    // --- luxe / light ---
    "Gold on Black": { room: "#000000", body_top: "#12100a", body_bot: "#070603", tray: "#0b0a06", silk: "#e8dcb0", key_top: "#d4a537", key_bot: "#8a6a16", key_line: "#f0cf6a", key_lit: "#fff0c0", amber: "#d4a537", knob_glow: "#d4a537", bezel_a: "#100e08", bezel_b: "#0b0a06" },
    "Royal": { body_top: "#0f0c16", silk: "#d8cfe8", key_top: "#6d3cff", key_bot: "#3e1f9a", key_line: "#a07aff", key_lit: "#e0d0ff", amber: "#d4a537", knob_glow: "#d4a537", green: "#d4a537" },
    "Carbon": { body_top: "#121315", body_bot: "#070808", silk: "#9aa0a8", key_top: "#4a4d52", key_bot: "#2e3034", key_line: "#6d7178", key_lit: "#aeb4bd", amber: "#aeb4bd", knob_glow: "#8a9099", green: "#8a9099" },
    "Bone (light shell)": { room: "#161514", body_top: "#d8d4c8", body_bot: "#b6b1a2", tray: "#c9c4b6", silk: "#2a2824", btn_top: "#e8e4d8", btn_bot: "#cfcabb", btn_ink: "#4a4840", key_top: "#2a2826", key_bot: "#161514", key_line: "#55514a", key_lit: "#fa5400", amber: "#c24a0a", knob_skirt_a: "#b6b1a2", knob_skirt_b: "#d8d4c8", knob_cap_a: "#cfcabb", knob_cap_b: "#efece2", knob_glow: "#fa5400", bezel_a: "#2a2824", bezel_b: "#1a1917" },
    // --- keybed looks: colourways that play to the 37-key piano bed (key_top paints the keys) ---
    "Ivory": { room: "#0e0c0a", body_top: "#241c14", body_bot: "#140f0a", tray: "#1a140e", silk: "#c9bfa6", key_top: "#f2ead6", key_bot: "#d4cab0", key_line: "#fff8e8", key_lit: "#ffffff", amber: "#c88a3a", knob_glow: "#c88a3a", bezel_a: "#1a140e", bezel_b: "#100c08" },
    "Tuxedo": { room: "#000000", body_top: "#0a0a0b", body_bot: "#050506", tray: "#090909", silk: "#c8c8c8", key_top: "#f4f4f2", key_bot: "#d4d4d2", key_line: "#ffffff", key_lit: "#ffffff", amber: "#e8e8e8", knob_glow: "#c8c8c8", bezel_a: "#0c0c0d", bezel_b: "#080809" },
    "UV Reactive": { room: "#000000", body_top: "#0b0710", body_bot: "#050308", tray: "#080510", silk: "#b89ae0", key_top: "#8b2fff", key_bot: "#4e168a", key_line: "#c48bff", key_lit: "#e8d0ff", amber: "#b06cff", knob_glow: "#8b2fff", green: "#b06cff", bezel_a: "#0a0612", bezel_b: "#060309" },
    "Rhodes": { room: "#120d08", body_top: "#1a130c", body_bot: "#0e0a06", tray: "#15100a", silk: "#d8c49a", key_top: "#caa15a", key_bot: "#8a6a30", key_line: "#e4c488", key_lit: "#fff0cc", amber: "#e0a84a", knob_glow: "#caa15a", bezel_a: "#140f0a", bezel_b: "#0d0906" },
    "Copper": { body_top: "#140e0b", key_top: "#c9743a", key_bot: "#8a4820", key_line: "#e89a66", key_lit: "#ffd8bf", amber: "#c9743a", knob_glow: "#c9743a" },
    "Mint": { body_top: "#0e1512", key_top: "#7fe0b4", key_bot: "#4a9e78", key_line: "#aef0d4", key_lit: "#e0fff0", amber: "#7fe0b4", knob_glow: "#7fe0b4", green: "#7fe0b4" },
    "Blossom": { room: "#14100e", body_top: "#1a1418", body_bot: "#0f0b0d", silk: "#e8c4d2", key_top: "#ffb8cf", key_bot: "#c87092", key_line: "#ffd8e6", key_lit: "#fff0f6", amber: "#ff8ab0", knob_glow: "#ffb8cf" },
    "Slate": { body_top: "#121519", key_top: "#5a6b80", key_bot: "#39485a", key_line: "#8aa0b8", key_lit: "#d0dced", amber: "#8aa0b8", knob_glow: "#5a6b80" },
  };

  // how the presets are grouped in the dropdown (names must match PRESETS keys). The first group is
  // the device's own hardware colourways — the SMK-37 page shows the SMK-37's, the FM-1 page the FM-1's.
  const HW_GROUP = DEVICE === "smk37"
    ? ["Factory colours", ["SMK-37 Black", "SMK-37 White", "SMK-37 Grey-Orange", "SMK-37 Red"]]
    : ["FM-1 hardware colours", ["FM-1 Black", "FM-1 Orange", "FM-1 Green", "FM-1 Navy", "FM-1 Purple", "FM-1 Grey", "FM-1 Brown", "FM-1 Pink", "FM-1 White / Green", "FM-1 White / Grey", "FM-1 White / Blue"]];
  const GROUPS = [
    HW_GROUP,
    ["House looks", ["Anthracite keys", "Electro Orange", "Blackout"]],
    ["Neon / synth", ["Nike Volt", "Miami", "Vaporwave", "Sunset", "Infrared"]],
    ["Jewel tones", ["Crimson", "Cobalt", "Emerald", "Lagoon", "Amethyst", "Stealth Green", "Ice"]],
    ["Luxe / light", ["Gold on Black", "Royal", "Carbon", "Bone (light shell)"]],
    ["Keybed looks", ["Ivory", "Tuxedo", "UV Reactive", "Rhodes", "Copper", "Mint", "Blossom", "Slate"]],
  ];

  function injectStyles() {
    if (document.getElementById("fm1-cz-style")) return;
    const el = document.createElement("style");
    el.id = "fm1-cz-style";
    el.textContent = `
      #fm1-cz-btn{background:var(--amber,#d8d8d8);color:var(--ui-on-accent,#111111);border:0;border-radius:999px;padding:4px 10px;
        font:600 11.5px/1 'Space Grotesk',-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer;white-space:nowrap}
      #fm1-cz .cz-tabs{display:flex;gap:6px;margin:2px 0 12px}
      #fm1-cz .cz-tab{flex:1;background:var(--ui-surface,#17181b);border:1px solid var(--ui-line,#2a2c31);color:var(--ui-text2,#aeb4bd);border-radius:8px;padding:7px;font:600 13px/1 inherit;cursor:pointer}
      #fm1-cz .cz-tab.on{background:var(--amber,#d8d8d8);color:var(--ui-on-accent,#111111);border-color:transparent}
      #fm1-cz .cz-sw{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 2px}
      #fm1-cz .cz-note{color:var(--ui-dim,#8c93a0);margin:4px 0 8px}
      #fm1-cz .cz-themes{display:grid;grid-template-columns:1fr 1fr;gap:7px}
      #fm1-cz .cz-theme{display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:8px 9px;border-radius:9px;
        border:1px solid var(--ui-line,#2a2c31);cursor:pointer;font:600 12.5px/1.1 inherit;text-align:left;
        box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 1px 2px rgba(0,0,0,.35)}
      #fm1-cz .cz-theme .dots{display:flex;gap:3px}
      #fm1-cz .cz-theme .dots i{width:12px;height:12px;border-radius:50%;box-shadow:0 0 0 1px rgba(127,127,127,.45)}
      #fm1-cz .cz-theme.on{outline:2px solid var(--amber);outline-offset:1px}
      #fm1-cz .cz-swatch{width:30px;height:30px;border-radius:50%;border:2px solid var(--ui-line,#2a2c31);cursor:pointer;padding:0;transition:transform .08s}
      #fm1-cz .cz-swatch:hover{border-color:#fff;transform:scale(1.1)}
      #fm1-cz-btn:hover{filter:brightness(1.1)}
      #fm1-cz{position:fixed;top:0;right:0;height:100%;width:320px;max-width:92vw;z-index:9999;background:var(--ui-pop,#0c0d0f);
        border-left:1px solid var(--ui-line,#232428);box-shadow:-10px 0 40px rgba(0,0,0,.6);transform:translateX(100%);
        transition:transform .22s ease;display:flex;flex-direction:column;color:var(--ui-text,#e9edf2);
        font:14px/1.4 'Space Grotesk',-apple-system,Segoe UI,Roboto,sans-serif}
      #fm1-cz.open{transform:none}
      #fm1-cz h2{margin:0;padding:14px 16px;font-size:16px;border-bottom:1px solid var(--ui-line,#1e1f22);display:flex;align-items:center;gap:8px}
      #fm1-cz .close{margin-left:auto;background:none;border:0;color:#9aa6b2;font-size:20px;cursor:pointer;line-height:1}
      #fm1-cz .body{overflow:auto;padding:12px 16px 90px;flex:1}
      #fm1-cz .sec{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--ui-dim,#8c93a0);margin:16px 0 6px}
      #fm1-cz .row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 0}
      #fm1-cz .row label{color:var(--ui-text2,#cfd4da)}
      #fm1-cz input[type=color]{width:42px;height:28px;border:1px solid #2a2c31;border-radius:7px;background:#000;padding:0;cursor:pointer}
      #fm1-cz select,#fm1-cz .file{width:100%;background:var(--ui-surface,#17181b);color:var(--ui-text,#e9edf2);border:1px solid var(--ui-line,#2a2c31);border-radius:8px;padding:8px;font:inherit;cursor:pointer}
      #fm1-cz input[type=range]{width:100%}
      #fm1-cz .decal-row{display:flex;gap:8px;align-items:center;margin-top:8px}
      #fm1-cz .decal-row button{flex:1;background:var(--ui-surface,#17181b);color:var(--ui-text,#e9edf2);border:1px solid var(--ui-line,#2a2c31);border-radius:8px;padding:7px;cursor:pointer}
      #fm1-cz .foot{position:absolute;bottom:0;left:0;right:0;display:flex;gap:8px;padding:12px 16px;background:var(--ui-pop,#0c0d0f);border-top:1px solid var(--ui-line,#1e1f22)}
      #fm1-cz .foot button{flex:1;border:0;border-radius:9px;padding:11px;font:600 14px/1 inherit;cursor:pointer}
      #fm1-cz .apply{background:var(--amber,#d8d8d8);color:var(--ui-on-accent,#111)}
      #fm1-cz .reset{background:var(--ui-line,#232428);color:var(--ui-text,#e9edf2)}
    `;
    document.head.appendChild(el);
  }

  // flood-fill background removal from the image edges (works best on a plain backdrop)
  function cutout(img, tol) {
    let w = img.naturalWidth, h = img.naturalHeight;
    const max = 720; if (Math.max(w, h) > max) { const s = max / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h), px = d.data;
    const corners = [0, (w - 1) * 4, (h - 1) * w * 4, (w * h - 1) * 4];
    let br = 0, bg = 0, bb = 0; for (const o of corners) { br += px[o]; bg += px[o + 1]; bb += px[o + 2]; }
    br /= 4; bg /= 4; bb /= 4;
    const t = (tol * tol) * 3;
    const seen = new Uint8Array(w * h), st = [];
    for (let x = 0; x < w; x++) { st.push(x, (h - 1) * w + x); }
    for (let y = 0; y < h; y++) { st.push(y * w, y * w + w - 1); }
    while (st.length) {
      const i = st.pop(); if (seen[i]) continue; seen[i] = 1; const o = i * 4;
      const dr = px[o] - br, dg = px[o + 1] - bg, db = px[o + 2] - bb;
      if (dr * dr + dg * dg + db * db > t) continue;
      px[o + 3] = 0;
      const x = i % w, y = (i / w) | 0;
      if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (y > 0) st.push(i - w); if (y < h - 1) st.push(i + w);
    }
    g.putImageData(d, 0, 0);
    return c.toDataURL("image/png");
  }

  window.initCustomize = function (FM1) {
    injectStyles();
    let skin = { ...FM1.SKIN_DEFAULT };
    try { skin = { ...skin, ...JSON.parse(localStorage.getItem(SKIN_KEY) || "{}") }; } catch {}

    // button in the top bar (next to the GitHub link); falls back to the body
    const btn = document.createElement("button"); btn.id = "fm1-cz-btn"; btn.type = "button"; btn.textContent = "Customize";
    const header = document.querySelector("header.site .wrap");
    if (header) header.appendChild(btn); else document.body.appendChild(btn);

    // panel
    const pan = document.createElement("div"); pan.id = "fm1-cz";
    pan.innerHTML = `<h2>Customize <button class="close" title="Close">×</button></h2><div class="body"></div>
      <div class="foot"><button class="reset">Reset</button><button class="apply">Apply</button></div>`;
    document.body.appendChild(pan);
    const outer = pan.querySelector(".body");
    // two tabs: Device (the synth skin) and Interface (the app's own colours)
    outer.insertAdjacentHTML("beforeend", `<div class="cz-tabs"><button type="button" class="cz-tab on" data-t="device">Device</button><button type="button" class="cz-tab" data-t="ui">Interface</button></div>`);
    const body = document.createElement("div"); outer.appendChild(body);         // device content appends here, unchanged
    const uipane = document.createElement("div"); uipane.hidden = true; outer.appendChild(uipane);
    outer.querySelectorAll(".cz-tab").forEach((t) => t.onclick = () => {
      outer.querySelectorAll(".cz-tab").forEach((x) => x.classList.toggle("on", x === t));
      body.hidden = t.dataset.t !== "device"; uipane.hidden = t.dataset.t !== "ui";
    });

    // --- Interface tab: the app's own colours (ui-theme.js): a theme, an accent, custom colours ---
    const TH = window.FM1Theme;
    let ui = TH.load();
    const persistUI = () => TH.save(ui);
    // a shared "look" in the URL (?look=…) previews someone's skin + interface for this visit,
    // without overwriting your own saved look — adopt it by touching any control or pressing Apply.
    // a look from outside (a shared link, an imported file) keeps only the colour fields the panel
    // and the interface know, as #rrggbb, so a stray or hostile one can't break either
    const HEX = /^#[0-9a-f]{6}$/i;
    const cleanSkin = (o) => { const c = {}; if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, v] of Object.entries(o)) if (k in FM1.SKIN_DEFAULT && HEX.test(v)) c[k] = v; return c; };
    const cleanUI = (o) => {
      const c = {}; if (!o || typeof o !== "object" || Array.isArray(o)) return c;
      if (typeof o.theme === "string" && Object.hasOwn(TH.THEMES, o.theme)) c.theme = o.theme;
      for (const k of [...TH.FIELDS, "accent"]) if (HEX.test(o[k])) c[k] = o[k];
      return c;
    };
    const czParams = new URLSearchParams(location.search);
    try {
      const lk = czParams.get("look");
      if (lk) {
        const o = JSON.parse(decodeURIComponent(escape(atob(lk.replace(/-/g, "+").replace(/_/g, "/")))));
        if (o && o.s) skin = { ...FM1.SKIN_DEFAULT, ...cleanSkin(o.s) };
        if (o && o.u && typeof o.u === "object") ui = cleanUI(o.u);
        else if (o && HEX.test(o.a)) ui = { accent: o.a };
      }
    } catch (e) { console.warn("shared look not read:", e); }
    uipane.insertAdjacentHTML("beforeend", `<div class="sec">Theme</div>
      <p class="cz-note">Colours for the app itself: the page, panels, controls and text. (The synth's own colours live on the Device tab.)</p>`);
    const themes = document.createElement("div"); themes.className = "cz-themes"; uipane.appendChild(themes);
    const themeBtns = {};
    for (const [name, t] of Object.entries(TH.THEMES)) {
      const b = document.createElement("button"); b.type = "button"; b.className = "cz-theme"; b.dataset.theme = name;
      b.style.background = `linear-gradient(135deg, ${t.panel}, ${t.bg})`; b.style.color = t.text;
      b.innerHTML = `<span class="nm">${name}</span><span class="dots">` +
        [t.bg, t.panel, t.surface, t.text, t.accent].map((c) => `<i style="background:${c}"></i>`).join("") + `</span>`;
      b.onclick = () => { ui = { theme: name }; refreshUI(true); };
      themes.appendChild(b); themeBtns[name] = b;
    }
    uipane.insertAdjacentHTML("beforeend", `<div class="sec">Accent colour</div>
      <p class="cz-note">Buttons, links, highlights and the Tape cable.</p>`);
    const sw = document.createElement("div"); sw.className = "cz-sw"; uipane.appendChild(sw);
    for (const c of ["#ff2d95", "#2f6bff", "#10b981", "#9b5cff", "#ffd400", "#ff3a3a", "#22e0d6", "#7cc48a", "#e9e6de", TH.DEFAULT_ACCENT]) {
      const b = document.createElement("button"); b.type = "button"; b.className = "cz-swatch"; b.style.background = c; b.title = c;
      b.onclick = () => { ui.accent = c; refreshUI(true); }; sw.appendChild(b);
    }
    uipane.insertAdjacentHTML("beforeend", `<div class="sec">Custom colours</div>`);
    const LABELS = { bg: "Background", panel: "Panels", surface: "Controls", text: "Text", accent: "Accent" };
    const pickers = {};
    for (const k of TH.FIELDS) {
      const row = document.createElement("div"); row.className = "row"; row.innerHTML = `<label>${LABELS[k]}</label>`;
      const inp = document.createElement("input"); inp.type = "color"; inp.dataset.field = k;
      inp.oninput = () => { ui[k] = inp.value; refreshUI(true); };
      row.appendChild(inp); uipane.appendChild(row); pickers[k] = inp;
    }
    const note = document.createElement("p"); note.className = "cz-note cz-contrast"; note.hidden = true;
    note.textContent = "Text colour adjusted so it stays readable on these panels.";
    uipane.appendChild(note);
    const resetUI = document.createElement("button"); resetUI.type = "button"; resetUI.className = "file"; resetUI.textContent = "Reset to default";
    resetUI.style.marginTop = "10px";
    resetUI.onclick = () => { ui = {}; refreshUI(true); };
    uipane.appendChild(resetUI);
    function refreshUI(save) {
      const t = TH.apply(ui);
      if (save) persistUI();
      const cur = TH.FIELDS.some((k) => k !== "accent" && ui[k]) ? "" : (ui.theme || TH.DEFAULT_THEME);
      for (const [n, b] of Object.entries(themeBtns)) b.classList.toggle("on", n === cur);
      for (const k of TH.FIELDS) pickers[k].value = t[k];
      const d = TH.isStock(ui) ? null : TH.derive(t);
      note.hidden = !d || d.text.toLowerCase() === t.text.toLowerCase();
    }
    refreshUI(false);

    const apply = () => { try { FM1.applySkin(skin); } catch (e) {} };
    const persist = () => { try { localStorage.setItem(SKIN_KEY, JSON.stringify(skin)); } catch {} };

    // presets
    body.insertAdjacentHTML("beforeend", `<div class="sec">Preset</div>`);
    const sel = document.createElement("select");
    sel.innerHTML = `<option value="">Custom…</option>` +
      GROUPS.map(([label, names]) => `<optgroup label="${label}">` + names.map((n) => `<option>${n}</option>`).join("") + `</optgroup>`).join("");
    // apply a preset from the defaults (not the current skin) so each one is a clean, complete look
    sel.onchange = () => { const p = PRESETS[sel.value]; if (p) { skin = { ...FM1.SKIN_DEFAULT, ...p }; apply(); persist(); rebuildInputs(); } };
    body.appendChild(sel);

    // colour controls
    body.insertAdjacentHTML("beforeend", `<div class="sec">Colours</div>`);
    const inputs = [];
    for (const ctl of CONTROLS) {
      const row = document.createElement("div"); row.className = "row";
      const lab = document.createElement("label"); lab.textContent = ctl.label;
      const inp = document.createElement("input"); inp.type = "color"; inp.value = ctl.get(skin) || "#000000";
      inp.oninput = () => { skin = { ...skin, ...ctl.set(inp.value) }; apply(); persist(); sel.value = ""; };
      row.appendChild(lab); row.appendChild(inp); body.appendChild(row);
      inputs.push({ ctl, inp });
    }
    const rebuildInputs = () => { for (const { ctl, inp } of inputs) inp.value = ctl.get(skin) || "#000000"; };

    // one-tap swatches for the key-light colour — the colour a played key (and the lit controls)
    // glow in. Sets key_lit; the "Key light" picker above still takes any custom colour.
    body.insertAdjacentHTML("beforeend", `<div class="sec">Key light colour</div>`);
    const GLOWS = [["White", "#e8e8e8"], ["Red", "#ff2a2a"], ["Orange", "#ff7a1a"], ["Volt", "#d7ff2e"], ["UV", "#b06cff"], ["Cyan", "#22e0d6"], ["Green", "#54e06a"]];
    const glowRow = document.createElement("div"); glowRow.className = "decal-row"; glowRow.style.flexWrap = "wrap";
    for (const [name, col] of GLOWS) {
      const b = document.createElement("button"); b.className = "glow-sw"; b.title = name;
      b.style.cssText = "display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line,#3a3a3a);border-radius:6px;padding:4px 9px;font-size:11px";
      b.innerHTML = `<span style="width:12px;height:12px;border-radius:50%;background:${col};box-shadow:0 0 7px ${col}"></span>${name}`;
      b.onclick = () => { skin = { ...skin, key_lit: col }; apply(); persist(); rebuildInputs(); sel.value = ""; };
      glowRow.appendChild(b);
    }
    body.appendChild(glowRow);

    // picture on the case (added to the shared overlay layer; any number allowed)
    body.insertAdjacentHTML("beforeend", `<div class="sec">Picture on the case</div>
      <p style="color:var(--ui-dim,#8c93a0);margin:4px 0 8px">Add any picture and it drops onto the machine. Keep "Remove background" on to cut it out of its backdrop. Then drag to move, corner to resize or rotate, × to remove. Want stickers instead? Use the <b>Stickers</b> button in the top bar — hundreds to pick from.</p>`);
    const file = document.createElement("input"); file.type = "file"; file.accept = "image/*"; file.className = "file";
    body.appendChild(file);
    const bgRow = document.createElement("label"); bgRow.className = "row"; bgRow.style.cursor = "pointer";
    bgRow.innerHTML = `<span>Remove background</span>`;
    const bgChk = document.createElement("input"); bgChk.type = "checkbox"; bgChk.checked = true; bgChk.style.width = "18px"; bgChk.style.height = "18px";
    bgRow.appendChild(bgChk); body.appendChild(bgRow);
    const tolWrap = document.createElement("div"); tolWrap.style.margin = "2px 0 4px";
    tolWrap.innerHTML = `<label style="font-size:12px;color:var(--ui-dim,#8c93a0)">Cut-out strength</label>`;
    const tol = document.createElement("input"); tol.type = "range"; tol.min = "10"; tol.max = "90"; tol.value = "40";
    tolWrap.appendChild(tol); body.appendChild(tolWrap);

    function imgToDataURL(img, max) {
      max = max || 720; let w = img.naturalWidth, h = img.naturalHeight;
      if (Math.max(w, h) > max) { const s = max / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h); return c.toDataURL("image/png");
    }
    file.onchange = () => {
      const f = file.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => { const src = bgChk.checked ? cutout(img, +tol.value) : imgToDataURL(img); if (window.FM1Overlay) window.FM1Overlay.addImage(src); };
      img.src = URL.createObjectURL(f);
      file.value = "";
    };

    // power tools: randomize, export/import skin, save panel PNG
    body.insertAdjacentHTML("beforeend", `<div class="sec">Tools</div>`);
    const tools = document.createElement("div"); tools.className = "decal-row"; tools.style.flexWrap = "wrap";
    tools.innerHTML = `<button class="rnd">Random</button><button class="exp">Export</button><button class="imp">Import</button><button class="png">Save PNG</button><button class="shr">Share look</button>`;
    body.appendChild(tools);
    const impFile = document.createElement("input"); impFile.type = "file"; impFile.accept = ".json,application/json"; impFile.hidden = true; body.appendChild(impFile);
    tools.querySelector(".rnd").onclick = () => {
      const h = () => "#" + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, "0");
      const o = h();
      skin = { ...skin, key_top: o, key_bot: dk(o, 0.6), key_line: lt(o, 1.4), key_lit: lt(o, 1.5), amber: o, knob_glow: o };
      apply(); persist(); rebuildInputs(); sel.value = "";
    };
    tools.querySelector(".exp").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(skin, null, 2)], { type: "application/json" }));
      a.download = "fm1-skin.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    tools.querySelector(".imp").onclick = () => impFile.click();
    impFile.onchange = async () => {
      const f = impFile.files[0]; if (!f) return;
      try {
        const o = JSON.parse(await f.text());
        if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("not a saved look");
        // keep only colour fields the panel knows, so a stray file can't break the skin
        const clean = cleanSkin(o);
        if (!Object.keys(clean).length) throw new Error("no colours in it");
        skin = { ...FM1.SKIN_DEFAULT, ...clean }; apply(); persist(); rebuildInputs(); sel.value = "";
      } catch (e) {
        window.FM1Issues?.show("look", { title: "Look not loaded", text: `${f.name}: ${e.message || e}. Pick a file saved with Export.`, level: "error" });
      } finally { impFile.value = ""; }
    };
    tools.querySelector(".png").onclick = () => {
      const c = FM1.panelCanvas; if (!c) return;
      // composite the panel + any pictures/stickers into one image
      const out = document.createElement("canvas"); out.width = c.width; out.height = c.height;
      const ctx = out.getContext("2d");
      ctx.drawImage(c, 0, 0);
      try { window.FM1Overlay && window.FM1Overlay.compositeOnto(ctx, c); } catch {}
      out.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "fm1-panel.png"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
    };
    // Share look: pack the skin (as a diff from defaults) + the interface theme into a ?look= link, with
    // the current firmware/clock, and copy it. Opening it previews the exact paint job.
    tools.querySelector(".shr").onclick = async (e) => {
      const btnEl = e.currentTarget;
      const base = FM1.SKIN_DEFAULT || {};
      const diff = {}; for (const k in skin) if (skin[k] !== base[k]) diff[k] = skin[k];
      const payload = { s: diff }; if (Object.keys(ui).length) payload.u = ui;
      const code = btoa(unescape(encodeURIComponent(JSON.stringify(payload)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      let fw = ""; try { const m = (document.getElementById("fullpage")?.getAttribute("href") || "").match(/[?&]fw=([^&]+)/); if (m) fw = decodeURIComponent(m[1]); } catch {}
      if (!fw) fw = czParams.get("fw") || "";
      const u = new URL(location.origin + location.pathname);
      if (fw) u.searchParams.set("fw", fw);
      const mhz = czParams.get("mhz"); if (mhz) u.searchParams.set("mhz", mhz);
      u.searchParams.set("look", code);
      try { await navigator.clipboard.writeText(u.toString()); btnEl.textContent = "✓ Link copied"; }
      catch { btnEl.textContent = "Copy failed"; }
      setTimeout(() => (btnEl.textContent = "Share look"), 1600);
    };

    // footer + open/close
    pan.querySelector(".apply").onclick = () => { apply(); persist(); };
    pan.querySelector(".reset").onclick = () => { skin = { ...FM1.SKIN_DEFAULT }; apply(); persist(); rebuildInputs(); sel.value = ""; };
    const setOpen = (open) => { pan.classList.toggle("open", open); if (window.FM1Overlay) window.FM1Overlay.setEditing(open, "customize"); };
    pan.querySelector(".close").onclick = () => setOpen(false);
    btn.onclick = () => setOpen(!pan.classList.contains("open"));

    // initial state
    apply();
  };
})();
