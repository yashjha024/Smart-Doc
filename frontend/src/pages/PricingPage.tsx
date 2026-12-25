import { useState } from "react";
import { Check } from "lucide-react";
import { Btn } from "../components/ui/Btn";
import { Badge } from "../components/ui/Badge";
import type { AppRoute } from "../types/navigation";

// Paid plans are shown for the design only; nothing can be purchased yet.
const PLANS = [
  { name: "Free", price: 0, period: "forever", desc: "For occasional personal use.", features: ["50 MB per file", "PDF compress, merge, split", "Image compress & convert", "Files deleted after 1 hour", "Standard speed"] },
  { name: "Pro", price: 12, period: "per month", desc: "For people who work with files daily.", features: ["Unlimited files", "500 MB per file", "All tools included", "Up to 100 files at once", "Faster processing", "Keep files for 7 days", "No FileCraft watermark", "Email support"] },
  { name: "Business", price: 49, period: "per month", desc: "For teams who need more.", features: ["Everything in Pro", "Up to 10 people", "2 GB per file", "Developer API access", "Keep files for 30 days", "Team login (SSO)", "Priority support"] },
];

const FAQ = [
  { q: "What happens to my files after I'm done?", a: "Your uploads and results are deleted automatically after an hour. We plan to let Pro keep files for 7 days and Business for 30." },
  { q: "Do I need an account?", a: "No. FileCraft doesn't have accounts yet, so you can open any tool and start." },
  { q: "When can I buy Pro or Business?", a: "We haven't set a date. Until then nothing here can be bought, and we never ask for a card." },
];

export function PricingPage({ onNav }: { onNav: (p: AppRoute) => void }) {
  const [annual, setAnnual] = useState(false);
  return (
    <div className="flex-1 pt-[64px] pb-24">
      <div className="max-w-7xl mx-auto px-5 lg:px-8">
        <header className="pt-14 pb-10 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div>
            <h1 className="font-display text-4xl sm:text-6xl max-w-[14ch]">FileCraft is free to use today</h1>
            <p className="mt-5 text-lg text-foreground/80 max-w-[52ch] leading-relaxed">Pro and Business aren't on sale yet. These are the prices we're planning.</p>
          </div>
          <button role="switch" aria-checked={annual} onClick={() => setAnnual(a => !a)} className="flex items-center gap-3 py-2 text-sm rounded-md self-start lg:self-auto">
            <span className={`w-10 h-6 rounded-full transition-colors relative ${annual ? "bg-primary" : "bg-switch-background"}`}><span className={`absolute left-0 top-1 w-4 h-4 rounded-full bg-white transition-transform ${annual ? "translate-x-5" : "translate-x-1"}`} /></span>
            <span className="font-semibold">Pay yearly</span>
            <Badge variant="success">Save 20%</Badge>
          </button>
        </header>
      </div>

      <div className="px-3 sm:px-5 lg:px-8">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-[1.25fr_1fr_1fr] rounded-xl overflow-hidden bg-card">
          {PLANS.map(plan => {
            const free = plan.price === 0;
            const price = annual ? Math.round(plan.price * 0.8) : plan.price;
            return (
              <section key={plan.name} aria-label={plan.name} className={`p-7 sm:p-10 flex flex-col ${free ? "mat" : "border-t lg:border-t-0 lg:border-l border-border first:border-0"}`}>
                <h2 className="text-xl font-semibold">{plan.name}</h2>
                <p className="text-foreground/80">{plan.desc}</p>
                <p className="mt-6 flex items-baseline gap-2"><span className={`font-display ${free ? "text-6xl" : "text-5xl"}`}>${price}</span><span className="text-foreground/80">{plan.period}</span></p>
                <div className="mt-6 mb-8 min-h-12 flex items-center">
                  {free ? <Btn sz="lg" onClick={() => onNav("home")}>Choose a tool</Btn> : <p className="font-semibold text-foreground/80">Not available yet</p>}
                </div>
                <ul className="space-y-2.5">
                  {plan.features.map(f => <li key={f} className="flex items-start gap-2.5"><Check size={17} strokeWidth={2.5} aria-hidden="true" className="shrink-0 mt-1 text-link" /><span className="text-foreground/90">{f}</span></li>)}
                </ul>
              </section>
            );
          })}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-5 lg:px-8 pt-20 grid lg:grid-cols-[1fr_2fr] gap-8">
        <h2 className="font-display text-3xl">Common questions</h2>
        <dl className="space-y-8">
          {FAQ.map(({ q, a }) => (
            <div key={q}>
              <dt className="text-lg font-semibold">{q}</dt>
              <dd className="mt-1 text-foreground/80 leading-relaxed max-w-[65ch]">{a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
