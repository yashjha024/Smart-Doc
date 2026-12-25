import { useState, useEffect, useRef } from "react";
import { MotionConfig } from "motion/react";
import { Toaster } from "sonner";
import { Navbar } from "./components/ui/Navbar";
import { Btn } from "./components/ui/Btn";
import { Footer } from "./components/ui/Footer";
import { HomePage } from "./pages/HomePage";
import { ToolWorkspacePage } from "./pages/ToolWorkspacePage";
import { BulkRenamerPage } from "./pages/BulkRenamerPage";
import { SignPdfPage } from "./pages/SignPdfPage";
import { VerifyPdfPage } from "./pages/VerifyPdfPage";
import { FeaturesPage } from "./pages/FeaturesPage";
import { PricingPage } from "./pages/PricingPage";
import { BlogPage, BlogPostPage } from "./pages/BlogPage";
import { useHashRoute } from "./hooks/useHashRoute";
import { BLOG_POSTS, TOOLS } from "./config/tools";

const TITLES: Record<string, string> = { features: "Features", pricing: "Pricing", blog: "Guides" };

function titleOf(route: string): string {
  const [section, id] = route.split("/");
  const name = section === "workspace" ? TOOLS.find(t => t.id === id)?.name ?? "Tool not found"
    : section === "blog" && id ? BLOG_POSTS.find(p => p.id === id)?.title ?? "Guide not found"
    : TITLES[section];
  return name ? `${name} | FileCraft` : "FileCraft: tools for PDFs, images and files";
}

export function App() {
  const { route, navigate } = useHashRoute();

  // Theme: index.html sets the .dark class before first paint; read it from there.
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains("dark"));

  const toggleTheme = () => {
    setIsDark(prev => {
      const n = !prev;
      try { localStorage.setItem("fc-theme", n ? "dark" : "light"); } catch { /* storage blocked */ }
      document.documentElement.classList.toggle("dark", n);
      return n;
    });
  };

  // New page: name it, start at the top, and move focus to its heading so screen readers announce it.
  const shown = useRef(route);
  useEffect(() => {
    document.title = titleOf(route);
    if (shown.current === route) return;
    shown.current = route;
    window.scrollTo(0, 0);
    const target = document.querySelector<HTMLElement>("#main h1") ?? document.getElementById("main");
    if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
  }, [route]);

  const isWorkspace = route.startsWith("workspace/");

  const renderPage = () => {
    if (route === "features") return <FeaturesPage />;
    if (route === "pricing") return <PricingPage />;
    if (route === "blog") return <BlogPage />;
    if (route.startsWith("blog/")) return <BlogPostPage postId={route.slice("blog/".length)} />;
    if (isWorkspace) {
      const tool = TOOLS.find(t => t.id === route.slice("workspace/".length));
      if (!tool) return <div className="flex-1 max-w-6xl w-full mx-auto px-5 lg:px-8 pt-32"><h1 className="font-display text-3xl mb-5">This tool doesn't exist</h1><Btn v="secondary" to="home">See all tools</Btn></div>;
      if (tool.id === "bulk-rename") return <BulkRenamerPage tool={tool} />;
      if (tool.id === "sign-pdf") return <SignPdfPage tool={tool} />;
      if (tool.id === "verify-pdf") return <VerifyPdfPage tool={tool} />;
      return <ToolWorkspacePage key={tool.id} tool={tool} />;
    }
    return <HomePage onSelect={(t) => navigate(`workspace/${t.id}`)} />;
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="flex flex-col min-h-screen bg-background">
      <a href="#main" onClick={e => { e.preventDefault(); document.getElementById("main")?.focus(); }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-3 focus:py-2 focus:rounded-lg focus:bg-primary focus:text-primary-foreground">Skip to content</a>
      <Navbar route={route} isDark={isDark} toggleTheme={toggleTheme} />
      <main id="main" tabIndex={-1} className="flex-1 flex flex-col focus:outline-none">
        {renderPage()}
      </main>
      {!isWorkspace && <Footer />}
      <Toaster position="bottom-right" theme={isDark ? "dark" : "light"} />
    </div>
    </MotionConfig>
  );
}
