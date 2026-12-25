import { Btn } from "../components/ui/Btn";
import { TOOLS } from "../config/tools";
import type { AppRoute } from "../types/navigation";

const HOUR = [
  { title: "You add a file", text: "Drag it onto the page or choose it. PDFs, images and ZIPs all work." },
  { title: "You work with it", text: "Check the settings, run the tool and download the result." },
  { title: "We delete everything", text: "Your upload and the result are both removed." },
];
const ALIGN = ["", "md:text-center md:mx-auto", "md:text-right md:ml-auto"];

export function FeaturesPage({ onNav }: { onNav: (p: AppRoute) => void }) {
  const working = TOOLS.filter(t => t.status !== "coming-soon").length;
  const facts = [
    { title: "No account", text: "Open a tool and start. There is no email to give and no password to make." },
    { title: "Nothing to install", text: "It runs in the browser on a phone, tablet or laptop." },
    { title: "Many files at once", text: "Add a whole batch and the same settings are used for every file." },
    { title: "See it before you save it", text: "Pages, crops and new sizes show up on screen while you work." },
    { title: "Your files stay yours", text: "We don't read them, share them or run analytics on them." },
    { title: `${working} tools in one place`, text: "PDF, image and file tools all work the same way." },
  ];

  return (
    <div className="flex-1 pt-[64px] pb-24">
      <div className="max-w-7xl mx-auto px-5 lg:px-8">
        <header className="pt-14 pb-12">
          <h1 className="font-display text-4xl sm:text-6xl max-w-[18ch]">Your files are deleted after an hour</h1>
          <p className="mt-5 text-lg text-foreground/80 max-w-[56ch] leading-relaxed">Add a file, take the result, and we clear both away. Here is that hour from start to finish.</p>
        </header>
      </div>

      <section aria-label="What happens to your file" className="px-3 sm:px-5 lg:px-8">
        <div className="mat max-w-7xl mx-auto rounded-xl px-6 py-10 sm:p-12">
          {/* Wide screens: a ruler with a tick for every minute, and a bar for the time we hold the file */}
          <div aria-hidden="true" className="hidden md:block">
            <div className="flex justify-between items-end h-8">
              {Array.from({ length: 61 }, (_, m) => (
                <span key={m} className={`w-px ${m % 10 === 0 ? "h-8 bg-foreground" : m % 5 === 0 ? "h-5 bg-foreground/75" : "h-3 bg-foreground/50"}`} />
              ))}
            </div>
            <div className="h-2 bg-primary" />
            <div className="flex justify-between font-data mt-2">
              {[0, 10, 20, 30, 40, 50, 60].map(m => <span key={m} className="w-0 flex justify-center whitespace-nowrap">{m === 60 ? "60 min" : m}</span>)}
            </div>
          </div>
          <ol className="grid gap-8 md:mt-9 md:grid-cols-3 md:gap-6">
            {HOUR.map((h, i) => (
              <li key={h.title} className={`border-l-4 border-primary pl-4 md:border-0 md:pl-0 max-w-[32ch] ${ALIGN[i]}`}>
                <h2 className="text-lg font-semibold leading-snug">{h.title}</h2>
                <p className="mt-1.5 text-foreground/85">{h.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-5 lg:px-8 pt-20">
        <h2 className="font-display text-3xl mb-10">What you can count on</h2>
        <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-9">
          {facts.map(f => (
            <div key={f.title}>
              <dt className="text-lg font-semibold">{f.title}</dt>
              <dd className="mt-1 text-foreground/80 leading-relaxed max-w-[40ch]">{f.text}</dd>
            </div>
          ))}
        </dl>
        <Btn sz="lg" className="mt-14" onClick={() => onNav("home")}>Choose a tool</Btn>
      </div>
    </div>
  );
}
