import { AppearanceProvider } from "../components/Appearance";
import "./globals.css";

const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const siteUrl = new URL(
  process.env.SITE_URL ||
    (vercelHost ? `https://${vercelHost}` : `http://localhost:${process.env.PORT || 5001}`),
);
const title = "CodeBooth | Real-Time Collaborative Code Editor";
const description =
  "Create or join a CodeBooth room to edit and run code together in real time, right in your browser.";
const preview = {
  url: new URL("/og-image.png", siteUrl).href,
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "CodeBooth — Code together, in real time. A collaborative code editor for your browser.",
};

export const metadata = {
  metadataBase: siteUrl,
  title,
  description,
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", type: "image/x-icon", sizes: "16x16 32x32 48x48" },
      { url: "/favicon-96x96.png", type: "image/png", sizes: "96x96" },
      { url: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
    ],
    apple: { url: "/apple-touch-icon.png", type: "image/png", sizes: "180x180" },
  },
  openGraph: {
    type: "website",
    siteName: "CodeBooth",
    url: siteUrl.href,
    title,
    description,
    images: [preview],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [preview],
  },
};

export const viewport = {
  themeColor: "#0c0d0f",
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
