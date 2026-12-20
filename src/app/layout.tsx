import { LEGACY_NAMESPACE } from "@/lib/legacyStorage";
import type { Metadata } from "next";
import { AccountProvider } from "@/context/Account";
import { ThemeProvider } from "@/context/ThemeContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "Querencia — A place for everything left unsaid",
  description:
    "A place to write about what you are carrying, with optional public sharing and optional accounts.",
  icons: {
    icon: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="dark" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('querencia_theme')||localStorage.getItem('${LEGACY_NAMESPACE}_theme')||'dark';document.documentElement.setAttribute('data-theme',t);if(t==='dark'){document.documentElement.classList.add('dark');document.documentElement.classList.remove('light');}else{document.documentElement.classList.add('light');document.documentElement.classList.remove('dark');}}catch(e){document.documentElement.setAttribute('data-theme','dark');document.documentElement.classList.add('dark');}})();`,
          }}
        />
      </head>
      <body className="min-h-screen flex flex-col font-sans antialiased bg-bg-primary text-text-primary selection:bg-selection-bg">
        <a href="#main-content" className="skip-link">Skip to main content</a>
        <ThemeProvider><AccountProvider>{children}</AccountProvider></ThemeProvider>
      </body>
    </html>
  );
}
