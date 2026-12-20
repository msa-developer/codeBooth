import { AppearanceProvider } from "../components/Appearance";
import Providers from "./providers";
import "./tokens.css";
import "./base.css";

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
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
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
        })()`,
          }}
        />
      </head>
      <body style={{ margin: 0 }}>
        <Providers>
          <AppearanceProvider>{children}</AppearanceProvider>
        </Providers>
      </body>
    </html>
  );
}
