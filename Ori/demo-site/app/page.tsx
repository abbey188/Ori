import dynamic from "next/dynamic";
import Nav from "./components/Nav";
import Hero from "./components/Hero";
import StatsBar from "./components/StatsBar";
import Problem from "./components/Problem";
import Solution from "./components/Solution";
import HowItWorks from "./components/HowItWorks";
import CredentialExplorer from "./components/CredentialExplorer";
import OarsBreakdown from "./components/OarsBreakdown";
import Developers from "./components/Developers";
import Market from "./components/Market";
import Waitlist from "./components/Waitlist";
import Footer from "./components/Footer";

// Load Demo lazily — heavy client code, not needed for LCP
const Demo = dynamic(() => import("./components/Demo/index"), {
  loading: () => (
    <div
      id="demo"
      className="py-32 px-6 flex items-center justify-center"
      style={{ borderTop: "1px solid #032D7A", borderBottom: "1px solid #032D7A" }}
    >
      <span className="text-[#6B90C8] text-xs tracking-widest" style={{ fontFamily: "var(--font-mono)" }}>
        LOADING DEMO...
      </span>
    </div>
  ),
});

export default function Home() {
  return (
    <main>
      <Nav />
      <Hero />
      <StatsBar />
      <Problem />
      <Solution />
      <HowItWorks />
      <Demo />
      <CredentialExplorer />
      <OarsBreakdown />
      <Developers />
      <Market />
      <Waitlist />
      <Footer />
    </main>
  );
}
