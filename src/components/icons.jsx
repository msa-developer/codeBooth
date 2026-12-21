const half = "M128 8V88L96 120V200C48 200 8 158 8 104C8 51 51 8 104 8Z";

export const SyncMark = (props) => (
  <svg
    viewBox="0 0 256 256"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
    {...props}
  >
    <path d={half} />
    <path d={half} transform="rotate(180 128 128)" />
  </svg>
);
