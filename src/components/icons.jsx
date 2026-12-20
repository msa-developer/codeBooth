/**
 * Inline ink icons — 1.5px strokes on the Geist grid.
 */

const svgProps = {
  width: "14",
  height: "14",
  viewBox: "0 0 16 16",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: "1.5",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
};

export const CopyIcon = (props) => (
  <svg {...svgProps} {...props}>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.5" />
    <path d="M10.5 5.5v-2a1.5 1.5 0 0 0-1.5-1.5H4a1.5 1.5 0 0 0-1.5 1.5v5A1.5 1.5 0 0 0 4 10.5h1.5" />
  </svg>
);

export const PlayIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M5 3.5v9l7.5-4.5L5 3.5z" fill="currentColor" stroke="none" />
  </svg>
);

export const ArrowLeftIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M6 3L2 8l4 5" />
    <path d="M2 8h12" />
  </svg>
);

export const CheckIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M3 8.5l3.5 3.5L13 4.5" />
  </svg>
);

export const ExternalLinkIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M6 4h6v6" />
    <path d="M12 4L4 12" />
    <path d="M11 2h3v3" />
  </svg>
);

export const MicIcon = (props) => (
  <svg {...svgProps} {...props}>
    <rect x="6" y="2" width="4" height="7" rx="2" />
    <path d="M3.75 7.25a4.25 4.25 0 0 0 8.5 0" />
    <path d="M8 11.5V14" />
  </svg>
);

export const MicOffIcon = (props) => (
  <svg {...svgProps} {...props}>
    <rect x="6" y="2" width="4" height="7" rx="2" />
    <path d="M3.75 7.25a4.25 4.25 0 0 0 8.5 0" />
    <path d="M8 11.5V14" />
    <path d="M3 3l10 10" />
  </svg>
);

export const MenuIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
  </svg>
);

export const CloseIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);

export const SyncMark = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M2 6h8.5L8 3.5M14 10H5.5L8 12.5" />
  </svg>
);

export const CodeIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="m5 4-4 4 4 4m6-8 4 4-4 4" />
  </svg>
);

export const TerminalIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="m2 4 4 4-4 4m6 0h6" />
  </svg>
);

export const LinkIcon = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M6.5 10.5 9.5 7.5M5 8l-2 2a2.1 2.1 0 0 0 3 3l2-2m0-6 2-2a2.1 2.1 0 0 1 3 3l-2 2" />
  </svg>
);

export const MonitorIcon = () => (
  <svg {...svgProps}>
    <rect x="1" y="2" width="14" height="10" rx="2" />
    <path d="M8 12v2m-3 0h6" />
  </svg>
);
export const SunIcon = () => (
  <svg {...svgProps}>
    <circle cx="8" cy="8" r="3" />
    <path d="M8 1v1m0 12v1M1 8h1m12 0h1M3 3l1 1m8 8 1 1M3 13l1-1m8-8 1-1" />
  </svg>
);
export const MoonIcon = () => (
  <svg {...svgProps}>
    <path d="M14 10A6.4 6.4 0 0 1 6 2a6.4 6.4 0 1 0 8 8Z" />
  </svg>
);
