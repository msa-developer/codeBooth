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

export const SyncMark = (props) => (
  <svg {...svgProps} {...props}>
    <path d="M2 6h8.5L8 3.5M14 10H5.5L8 12.5" />
  </svg>
);
