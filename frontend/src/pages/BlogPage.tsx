import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { Btn } from "../components/ui/Btn";
import { categoryOf } from "../config/accents";
import { BLOG_POSTS, type BlogPost } from "../config/tools";
import { BLOG_ARTICLES } from "../config/blog";
import type { AppRoute } from "../types/navigation";

const TAG_CATEGORY: Record<string, "pdf" | "image" | "file"> = { PDF: "pdf", Images: "image", Files: "file" };

function Meta({ post }: { post: BlogPost }) {
  return (
    <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
      <span className={`font-semibold ${categoryOf(TAG_CATEGORY[post.tag] ?? "file").text}`}>{post.tag}</span>
      <span>{post.date}</span>
      <span>{post.readTime}</span>
    </p>
  );
}

export function BlogPage({ onNav }: { onNav: (p: AppRoute) => void }) {
  const [email, setEmail] = useState("");
  return (
    <div className="flex-1 pt-[64px] pb-24">
      <div className="max-w-7xl mx-auto px-5 lg:px-8">
        <h1 className="font-display text-4xl sm:text-6xl pt-14 pb-12">Guides</h1>
        <ul className="grid lg:grid-cols-3 gap-4">
          {BLOG_POSTS.map((post, i) => (
            <li key={post.id} className={i === 0 ? "lg:col-span-3" : ""}>
              <button onClick={() => onNav(`blog/${post.id}`)} className={`group sheet w-full h-full text-left flex flex-col gap-4 ${i === 0 ? "p-8 sm:p-12" : "p-7"}`}>
                <Meta post={post} />
                <span className={`font-display group-hover:underline decoration-2 underline-offset-4 pr-4 ${i === 0 ? "text-3xl sm:text-4xl max-w-[24ch]" : "text-xl"}`}>{post.title}</span>
                <span className="font-normal text-foreground/80 leading-relaxed max-w-[65ch]">{post.excerpt}</span>
              </button>
            </li>
          ))}
        </ul>

        <section className="mt-20 grid md:grid-cols-2 gap-6 md:items-end">
          <div>
            <h2 className="font-display text-2xl">Get new guides by email</h2>
            <p className="mt-2 text-foreground/80">Short, practical tips about working with files. Not running yet, so nothing is saved.</p>
          </div>
          <form className="flex gap-2 md:justify-end" onSubmit={e => { e.preventDefault(); setEmail(""); toast("The newsletter isn't running yet. Your address wasn't saved."); }}>
            <label htmlFor="newsletter-email" className="sr-only">Email address</label>
            <input id="newsletter-email" type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" className="flex-1 md:max-w-xs min-w-0 px-3 py-2.5 text-sm bg-card border border-foreground/25 rounded-md placeholder:text-muted-foreground" />
            <Btn>Subscribe</Btn>
          </form>
        </section>
      </div>
    </div>
  );
}

export function BlogPostPage({ postId, onNav }: { postId: string; onNav: (p: AppRoute) => void }) {
  const post = BLOG_POSTS.find(p => p.id === postId);
  const article = post ? BLOG_ARTICLES[post.id] : undefined;

  if (!post || !article) {
    return (
      <div className="flex-1 max-w-7xl w-full mx-auto px-5 lg:px-8 pt-32 pb-24">
        <h1 className="font-display text-3xl mb-5">This guide doesn't exist</h1>
        <Btn v="secondary" onClick={() => onNav("blog")}>See all guides</Btn>
      </div>
    );
  }

  return (
    <div className="flex-1 pt-[64px] pb-24">
      <article className="max-w-[42rem] mx-auto px-5 pt-10">
        <button onClick={() => onNav("blog")} className="flex items-center gap-1.5 text-sm text-foreground/75 hover:text-foreground mb-10"><ArrowLeft size={15} /> All guides</button>
        <Meta post={post} />
        <h1 className="font-display text-4xl sm:text-5xl mt-4 mb-10">{post.title}</h1>
        <div className="space-y-9">
          {article.sections.map(s => (
            <section key={s.heading}>
              <h2 className="text-xl font-semibold mb-2">{s.heading}</h2>
              <p className="text-lg text-foreground/85 leading-relaxed">{s.body}</p>
            </section>
          ))}
        </div>
        <div className="mat mt-14 p-8 rounded-xl">
          <p className="text-lg font-semibold mb-4">Try it on your own file</p>
          <Btn onClick={() => onNav(`workspace/${article.toolId}`)}>{article.toolCta}</Btn>
        </div>
        <h2 className="text-xl font-semibold mt-14 mb-3">More guides</h2>
        <ul className="space-y-2">
          {BLOG_POSTS.filter(p => p.id !== post.id).slice(0, 2).map(p => (
            <li key={p.id}><button onClick={() => onNav(`blog/${p.id}`)} className="text-left text-link underline underline-offset-4">{p.title}</button></li>
          ))}
        </ul>
      </article>
    </div>
  );
}
