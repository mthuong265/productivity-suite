/**
 * Offline Lucide-Animated (<lucide-icon>) Web Component.
 * Authentic Lucide 24x24 stroke-2 geometry with per-layer spring animations
 * inspired by https://lucide-animated.com/
 */

const LUCIDE_ANIMATED_CSS = `
:host {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  line-height: 0;
}
svg {
  overflow: visible;
  stroke: currentColor;
  fill: none;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.la-play .la-bounce {
  animation: la-bounce 0.42s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-box: fill-box;
  transform-origin: center;
}
.la-play .la-spin {
  animation: la-spin 0.55s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-box: fill-box;
  transform-origin: center;
}
.la-play .la-spin-ccw {
  animation: la-spin-ccw 0.55s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-box: fill-box;
  transform-origin: center;
}
.la-play .la-draw {
  stroke-dasharray: 40;
  stroke-dashoffset: 40;
  animation: la-draw 0.42s ease-out forwards;
}
.la-play .la-lift {
  animation: la-lift 0.38s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-box: fill-box;
  transform-origin: center;
}
.la-play .la-tilt {
  animation: la-tilt 0.44s cubic-bezier(0.34, 1.56, 0.64, 1);
  transform-box: fill-box;
  transform-origin: center;
}
.la-play .la-shake {
  animation: la-shake 0.42s ease-in-out;
  transform-box: fill-box;
  transform-origin: center;
}
.la-play .la-expand-l {
  animation: la-expand-l 0.38s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.la-play .la-expand-r {
  animation: la-expand-r 0.38s cubic-bezier(0.34, 1.56, 0.64, 1);
}
@keyframes la-bounce {
  0% { transform: scale(1); }
  45% { transform: scale(1.16); }
  100% { transform: scale(1); }
}
@keyframes la-spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
@keyframes la-spin-ccw {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(-180deg); }
}
@keyframes la-draw {
  to { stroke-dashoffset: 0; }
}
@keyframes la-lift {
  0% { transform: translateY(0); }
  45% { transform: translateY(-2.5px); }
  100% { transform: translateY(0); }
}
@keyframes la-tilt {
  0% { transform: rotate(0deg); }
  35% { transform: rotate(-12deg) scale(1.06); }
  70% { transform: rotate(8deg); }
  100% { transform: rotate(0deg); }
}
@keyframes la-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-2px); }
  50% { transform: translateX(2px); }
  75% { transform: translateX(-1.5px); }
}
@keyframes la-expand-l {
  0%, 100% { transform: translateX(0); }
  50% { transform: translateX(-2px); }
}
@keyframes la-expand-r {
  0%, 100% { transform: translateX(0); }
  50% { transform: translateX(2px); }
}
@media (prefers-reduced-motion: reduce) {
  .la-play * { animation: none !important; }
}
`;

const ICONS = {
  "clipboard-check": `
    <rect width="8" height="4" x="8" y="2" rx="1" ry="1" class="la-lift"/>
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
    <path d="m9 14 2 2 4-4" class="la-draw"/>
  `,
  "clipboard-list": `
    <rect width="8" height="4" x="8" y="2" rx="1" ry="1" class="la-lift"/>
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
    <path d="M12 11h4" class="la-draw"/>
    <path d="M12 16h4" class="la-draw"/>
    <path d="M8 11h.01"/><path d="M8 16h.01"/>
  `,
  "file-text": `
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/>
    <path d="M14 2v4a2 2 0 0 0 2 2h4"/>
    <path d="M10 9H8" class="la-draw"/>
    <path d="M16 13H8" class="la-draw"/>
    <path d="M16 17H8" class="la-draw"/>
  `,
  "file-archive": `
    <path d="M10 12v-1"/><path d="M10 18v-2"/><path d="M10 7V6"/>
    <path d="M14 2v4a2 2 0 0 0 2 2h4"/>
    <path d="M15.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v16a2 2 0 0 0 .274 1.01"/>
    <circle cx="10" cy="20" r="2" class="la-bounce"/>
  `,
  "file-code": `
    <path d="M10 12.5 8 15l2 2.5" class="la-expand-l"/>
    <path d="m14 12.5 2 2.5-2 2.5" class="la-expand-r"/>
    <path d="M14 2v4a2 2 0 0 0 2 2h4"/>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/>
  `,
  "file": `
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" class="la-bounce"/>
    <path d="M14 2v4a2 2 0 0 0 2 2h4"/>
  `,
  "folder": `
    <path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" class="la-lift"/>
  `,
  "folder-open": `
    <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" class="la-lift"/>
  `,
  "image": `
    <rect width="18" height="18" x="3" y="3" rx="2" ry="2"/>
    <circle cx="9" cy="9" r="2" class="la-bounce"/>
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" class="la-lift"/>
  `,
  "film": `
    <rect width="18" height="18" x="3" y="3" rx="2" class="la-tilt"/>
    <path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/>
    <path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/>
  `,
  "history": `
    <g class="la-spin-ccw">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
      <path d="M3 3v5h5"/>
    </g>
    <path d="M12 7v5l4 2"/>
  `,
  "clock": `
    <circle cx="12" cy="12" r="10"/>
    <polyline points="12 6 12 12 16 14" class="la-spin"/>
  `,
  "calculator": `
    <rect width="16" height="20" x="4" y="2" rx="2"/>
    <line x1="8" x2="16" y1="6" y2="6" class="la-draw"/>
    <line x1="16" x2="16" y1="14" y2="18" class="la-bounce"/>
    <path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/>
    <path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/>
  `,
  "notebook-pen": `
    <path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/>
    <path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/>
    <path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" class="la-tilt"/>
  `,
  "globe": `
    <circle cx="12" cy="12" r="10"/>
    <g class="la-tilt">
      <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/>
      <path d="M2 12h20"/>
    </g>
  `,
  "search": `
    <g class="la-tilt">
      <circle cx="11" cy="11" r="8"/>
      <path d="m21 21-4.3-4.3"/>
    </g>
  `,
  "mail": `
    <rect width="20" height="16" x="2" y="4" rx="2"/>
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" class="la-lift"/>
  `,
  "palette": `
    <g class="la-tilt">
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/>
      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/>
      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>
      <circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/>
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>
    </g>
  `,
  "braces": `
    <path d="M8 3H7a2 2 0 0 0-2 2v5a2 2 0 0 1-2 2 2 2 0 0 1 2 2v5c0 1.1.9 2 2 2h1" class="la-expand-l"/>
    <path d="M16 21h1a2 2 0 0 0 2-2v-5c0-1.1.9-2 2-2a2 2 0 0 1-2-2V5a2 2 0 0 0-2-2h-1" class="la-expand-r"/>
  `,
  "minimize-2": `
    <polyline points="4 14 10 14 10 20" class="la-expand-r"/>
    <polyline points="20 10 14 10 14 4" class="la-expand-l"/>
    <line x1="14" x2="21" y1="10" y2="3"/>
    <line x1="3" x2="10" y1="21" y2="14"/>
  `,
  "key-round": `
    <g class="la-tilt">
      <path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/>
      <circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/>
    </g>
  `,
  "eye": `
    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/>
    <circle cx="12" cy="12" r="3" class="la-bounce"/>
  `,
  "pin": `
    <g class="la-tilt">
      <path d="M12 17v5"/>
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>
    </g>
  `,
  "app-window": `
    <rect x="2" y="4" width="20" height="16" rx="2" class="la-bounce"/>
    <path d="M10 4v4"/><path d="M2 8h20"/><path d="M6 4v4"/>
  `,
  "circle-check": `
    <circle cx="12" cy="12" r="10"/>
    <path d="m9 12 2 2 4-4" class="la-draw"/>
  `,
  "pipette": `
    <g class="la-tilt">
      <path d="m2 22 1-1h3l9-9"/>
      <path d="M3 21v-3l9-9"/>
      <path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>
    </g>
  `,
  "layers": `
    <path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z" class="la-lift"/>
    <path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/>
    <path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>
  `,
  "info": `
    <circle cx="12" cy="12" r="10"/>
    <path d="M12 16v-4" class="la-bounce"/>
    <path d="M12 8h.01" class="la-bounce"/>
  `,
  "copy": `
    <rect width="14" height="14" x="8" y="8" rx="2" ry="2" class="la-lift"/>
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
  `,
  "link": `
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" class="la-tilt"/>
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
  `,
  "languages": `
    <path d="m5 8 6 6" class="la-tilt"/>
    <path d="m4 14 6-6 2-3"/>
    <path d="M2 5h12"/>
    <path d="M7 2h1"/>
    <path d="m22 22-5-10-5 10" class="la-lift"/>
    <path d="M14 18h6"/>
  `,
  "sticky-note": `
    <path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z" class="la-lift"/>
    <path d="M15 3v4a2 2 0 0 0 2 2h4"/>
  `,
  "plus": `
    <path d="M5 12h14" class="la-bounce"/>
    <path d="M12 5v14" class="la-bounce"/>
  `,
  "pencil": `
    <path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" class="la-tilt"/>
    <path d="m15 5 4 4"/>
  `,
  "trash-2": `
    <path d="M3 6h18"/>
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" class="la-lift"/>
    <line x1="10" x2="10" y1="11" y2="17"/>
    <line x1="14" x2="14" y1="11" y2="17"/>
  `,
  "bell": `
    <path d="M10.268 21a2 2 0 0 0 3.464 0"/>
    <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" class="la-tilt"/>
  `,
  "circle-alert": `
    <g class="la-shake">
      <circle cx="12" cy="12" r="10"/>
      <line x1="12" x2="12" y1="8" y2="12"/>
      <line x1="12" x2="12.01" y1="16" y2="16"/>
    </g>
  `,
  "settings": `
    <g class="la-spin">
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/>
      <circle cx="12" cy="12" r="3"/>
    </g>
  `,
};

class LucideAnimatedIcon extends HTMLElement {
  static get observedAttributes() {
    return ["name", "size"];
  }

  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    this._render();
    this.addEventListener("mouseenter", () => this.play());
  }

  attributeChangedCallback() {
    this._render();
  }

  play() {
    const svg = this.shadowRoot?.querySelector("svg");
    if (!svg) return;
    svg.classList.remove("la-play");
    void svg.getBoundingClientRect();
    svg.classList.add("la-play");
  }

  _render() {
    const name = this.getAttribute("name") || "file";
    const size = this.getAttribute("size") || "20";
    const body = ICONS[name] || ICONS["file"];
    this.shadowRoot.innerHTML = `
      <style>${LUCIDE_ANIMATED_CSS}</style>
      <svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${body}</svg>
    `;
  }
}

if (!customElements.get("lucide-icon")) {
  customElements.define("lucide-icon", LucideAnimatedIcon);
}
