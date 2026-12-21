import { AppearanceProvider } from "../components/Appearance";
import "./globals.css";

export const metadata = {
  title: "Sync | Real-time collaborative code editor",
  description:
    "Create or join a Sync room to edit and run code together in real time, right in your browser.",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className="overflow-x-clip scroll-pt-3 scheme-light [scrollbar-color:var(--muted-foreground)_var(--background)] md:scroll-pt-24 dark:scheme-dark motion-safe:has-[#top]:scroll-smooth"
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(() => {
          const root = document.documentElement;
          let mode;
          try { mode = localStorage.getItem("sync-appearance") } catch {}
          root.dataset.mode = ["Light","Dark"].includes(mode) ? mode : "System";
          root.dataset.syncTheme = root.dataset.mode === "System"
            ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
            : mode.toLowerCase();
          root.classList.toggle("dark", root.dataset.syncTheme === "dark");
        })()`,
          }}
        />
      </head>
      <body className="overflow-x-clip bg-background font-sans text-base leading-[1.55] text-foreground antialiased caret-link">
        <AppearanceProvider>{children}</AppearanceProvider>
      </body>
    </html>
  );
}
