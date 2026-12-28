/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Fraunces } from "next/font/google";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { api } from "@/lib/api-client";
import { resolveImageUrl } from "@/lib/image-url";
// "Pick your floor" section वेगळ्या file मध्ये आहे: components/ExploreSection.tsx
import ExploreSection, {
  type ExploreProperty,
} from "@/components/ExploreSection";

gsap.registerPlugin(ScrollTrigger);

// Heading साठी serif font (बाकी text तुमच्या project चा default font वापरतो)
const display = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
  display: "swap",
});

// FIX 1: वेगळा type न बनवता ExploreSection चाच type वापरतो.
// त्यामुळे backend मधून येणारे totalFloors, floorPlanImage, roomImages हेही type मध्ये येतात.
type Property = ExploreProperty;

/* ------------------------------------------------------------------
   PHOTOS
   सगळे photos Unsplash (free license) वरून आहेत.
   तुमचे स्वतःचे photos वापरायचे असतील तर फक्त खालील URL बदला.
   Credits: Tobias Wilden, Luke van Zyl, Anders Jildén, Nate Watson,
   Daniel Brubaker, allPhoto Bangkok, Deborah Cortelazzi, Patrick Perkins,
   Francesca Tosolini, Kam Idris, Danilo Rios, Huy Nguyen, Naomi Hébert,
   Med Badr Chemmaoui (unsplash.com)
------------------------------------------------------------------- */
const photo = (id: string, width: number) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;

const PHOTOS = {
  hero: "/apartment-building.jpg",
  livingRoom: "/living-room.jpg",
  sofa: "/sofa.jpg",
  lounge: "/lounge.jpg",
  chair: "/chair.jpg",
  window: "/apartment-building.jpg",
  tvRoom: "/tv-room.jpg",
  kitchen: "/kitchen.jpg",
  workCorner: "/work-corner.jpg",
};

// आडव्या (horizontal) gallery मधले photos
const GALLERY = [
  {
    title: "Living room",
    src: PHOTOS.tvRoom,
    alt: "Modern living room with a television, armchair and framed art",
  },
  {
    title: "Kitchen",
    src: PHOTOS.kitchen,
    alt: "Bright modular kitchen with a steel refrigerator",
  },
  {
    title: "Work corner",
    src: PHOTOS.workCorner,
    alt: "Sunlit home office desk beside a sofa",
  },
  {
    title: "Lounge",
    src: PHOTOS.lounge,
    alt: "Beige couch and armchair in a calm lounge",
  },
];

// Navbar मधल्या links (desktop आणि mobile menu दोन्हीकडे हेच वापरले जातात)
const NAV_LINKS = [
  { href: "#home", label: "Home" },
  { href: "#properties", label: "Properties" },
  { href: "#explore", label: "Explore" },
  { href: "#features", label: "Features" },
  { href: "#contact", label: "Contact" },
];

type SortOption = "default" | "rent-low" | "rent-high";

// Marquee मध्ये फिरणारे शब्द
const MARQUEE_WORDS = ["Explore", "Register", "Get approved", "Move in"];

// Property ला स्वतःचा photo नसेल तर हे photos क्रमाने वापरले जातात
const PROPERTY_PHOTOS = [
  photo("photo-1515263487990-61b07816b324", 1000),
  photo("photo-1488972685288-c3fd157d7c7a", 1000),
  photo("photo-1561321698-40ae82a47b9e", 1000),
  photo("photo-1516501312919-d0cb0b7b60b8", 1000),
  photo("photo-1580041065738-e72023775cdc", 1000),
  photo("photo-1624204386084-dd8c05e32226", 1000),
];

const FEATURES = [
  {
    title: "Find your space",
    desc: "Browse every listed property with its location, monthly rent and unit count in one place.",
  },
  {
    title: "Manage it digitally",
    desc: "Your tenant dashboard keeps your rental information together, available whenever you need it.",
  },
  {
    title: "Keep it simple",
    desc: "Register once, get approved by your property admin, and sign in. No paperwork to chase.",
  },
];

const PORTAL_POINTS = [
  "Secure tenant authentication",
  "Personal tenant dashboard",
  "Simple registration process",
  "Admin-approved account access",
];

// सगळ्या form fields साठी एकच style (पुन्हा पुन्हा लिहायला नको)
const inputClass =
  "w-full rounded-xl border border-[#1C2321]/15 bg-white px-4 py-3.5 text-sm text-[#1C2321] outline-none transition placeholder:text-[#1C2321]/35 focus:border-[#1F4D3F] focus:ring-4 focus:ring-[#1F4D3F]/10 disabled:cursor-not-allowed disabled:opacity-50";

const labelClass = "mb-2 block text-xs font-medium text-[#1C2321]/70";

export default function LandingPage() {
  const router = useRouter();

  const mainRef = useRef<HTMLElement>(null);
  const [properties, setProperties] = useState<Property[]>([]);
  const [tab, setTab] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [propertiesLoading, setPropertiesLoading] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [reg, setReg] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    propertyName: "",
    unit: "",
  });

  const [msg, setMsg] = useState("");
  const [success, setSuccess] = useState(false);

  // "Explore floors" साठी निवडलेली property (निवडली नसेल तर नमुना building दिसते)
  const [exploreProperty, setExploreProperty] =
    useState<ExploreProperty | null>(null);

  // Mobile menu उघडा आहे की बंद
  const [menuOpen, setMenuOpen] = useState(false);

  // Properties शोधण्यासाठी (search) आणि क्रम लावण्यासाठी (sort)
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortOption>("default");

  // Search आणि sort लावल्यानंतर दाखवायच्या properties.
  // हे सगळं browser मध्येच होतं; backend ला नवीन request जात नाही.
  const visibleProperties = useMemo(() => {
    const text = query.trim().toLowerCase();

    const filtered = properties.filter((property) => {
      if (!text) return true;
      return (
        property.name.toLowerCase().includes(text) ||
        (property.location ?? "").toLowerCase().includes(text)
      );
    });

    if (sort === "default") return filtered;

    // Rent नसलेल्या properties नेहमी शेवटी ठेवतो
    return [...filtered].sort((a, b) => {
      if (a.rent == null && b.rent == null) return 0;
      if (a.rent == null) return 1;
      if (b.rent == null) return -1;
      return sort === "rent-low" ? a.rent - b.rent : b.rent - a.rent;
    });
  }, [properties, query, sort]);

  // Footer मधलं वर्ष. Next.js 16 मध्ये render करताना थेट new Date() वापरता येत नाही,
  // म्हणून ते browser मध्ये page load झाल्यावर useEffect मधून set करतो.
  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    void Promise.resolve().then(() => setYear(new Date().getFullYear()));
  }, []);

  // Backend मधून खऱ्या properties आणणे (logic आधीसारखाच आहे)
  useEffect(() => {
    api
      .get<
        | Array<Property & { address?: string; monthlyRevenue?: number }>
        | {
          data?: Array<
            Property & { address?: string; monthlyRevenue?: number }
          >;
        }
      >("/properties")
      .then((response) => {
        const list = Array.isArray(response)
          ? response
          : Array.isArray(response.data)
            ? response.data
            : [];
        const normalized = list.map((property) => ({
          ...property,
          location:
            property.location || property.address || "Location not specified",
          rent: property.rent ?? property.monthlyRevenue,
        }));
        setProperties(normalized);

        if (list[0]?.name) {
          setReg((prev) => ({
            ...prev,
            propertyName: list[0].name,
          }));
        }
      })
      .catch(() => {
        setProperties([]);
      })
      .finally(() => {
        setPropertiesLoading(false);
      });
  }, []);

  // GSAP: hero आणि scroll animations (page load झाल्यावर एकदाच)
  useEffect(() => {
    if (!mainRef.current) return;

    // Page refresh केल्यावर browser जुन्या scroll जागेवर (उदा. Properties) परत जातो,
    // त्यामुळे preloader नंतर hero ऐवजी मधलाच भाग दिसत होता. म्हणून नेहमी वरून सुरू करतो.
    ScrollTrigger.clearScrollMemory("manual");
    window.scrollTo(0, 0);

    const mm = gsap.matchMedia();

    // 0) GALLERY (फक्त मोठ्या screen वर): section जागेवर थांबतो (pin) आणि
    //    खाली scroll केल्यावर photos आडवे सरकतात.
    //    हा block सगळ्यात आधी ठेवला आहे, कारण pin मुळे खालच्या sections ची जागा बदलते.
    mm.add(
      "(prefers-reduced-motion: no-preference) and (min-width: 1024px)",
      () => {
        const ctx = gsap.context(() => {
          const track =
            mainRef.current?.querySelector<HTMLElement>(".gallery-track");
          if (!track) return;

          // किती आडवं सरकायचं = track ची पूर्ण रुंदी - screen ची रुंदी
          const distance = () =>
            track.scrollWidth - document.documentElement.clientWidth;

          gsap.to(track, {
            x: () => -distance(),
            ease: "none",
            scrollTrigger: {
              trigger: ".gallery-section",
              start: "top top",
              end: () => `+=${distance()}`,
              pin: true,
              scrub: 1,
              anticipatePin: 1,
              invalidateOnRefresh: true,
              refreshPriority: 1,
            },
          });
        }, mainRef);

        return () => ctx.revert();
      },
    );

    // "Reduce motion" चालू असेल तर animations चालत नाहीत
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        // 1) INTRO (preloader):
        //    - काळ्या पडद्यावर "ASTRA ESTATE" ही अक्षरं transparent आहेत,
        //      आणि त्यांच्या आतून real estate चा photo दिसतो.
        //    - मग camera "T" या अक्षराच्या आत शिरल्यासारखा zoom होतो, पडदा विरघळतो
        //      आणि hero दिसतो.
        const curtain =
          mainRef.current?.querySelector<HTMLElement>(".preloader-curtain");
        const target =
          mainRef.current?.querySelector<HTMLElement>(".preloader-target");

        // Zoom चा केंद्रबिंदू = "T" अक्षराचा मध्य. अक्षराच्या आत zoom केल्यामुळे
        // ते अक्षरच मोठं होऊन पूर्ण screen उघडतं.
        const setZoomOrigin = () => {
          if (!curtain || !target) return;
          const box = curtain.getBoundingClientRect();
          const letter = target.getBoundingClientRect();
          const x = letter.left + letter.width / 2 - box.left;
          const y = letter.top + letter.height / 2 - box.top;
          gsap.set(curtain, { transformOrigin: `${x}px ${y}px` });
        };

        // Smooth zoom ची युक्ती: scale थेट 1 -> 70 न करता, 70 चा "घात" (power) हळूहळू वाढवतो.
        // त्यामुळे zoom सुरुवातीला अलगद आणि शेवटी वेगवान वाटतो, मध्ये झटका बसत नाही.
        const MAX_ZOOM = 70;
        const zoom = { progress: 0 };

        const intro = gsap
          .timeline({ paused: true, defaults: { ease: "power3.out" } })
          // थोडा वेळ अक्षरं दिसू देतो; तोपर्यंत खालची रेष भरते
          .to(".preloader-line", {
            scaleX: 1,
            duration: 0.8,
            ease: "power2.inOut",
          })
          .addLabel("zoom")
          .call(setZoomOrigin, undefined, "zoom")
          .to(
            zoom,
            {
              progress: 1,
              duration: 1.2,
              ease: "sine.in",
              onUpdate: () => {
                if (curtain)
                  gsap.set(curtain, {
                    scale: Math.pow(MAX_ZOOM, zoom.progress),
                  });
              },
            },
            "zoom",
          )
          // zoom च्या शेवटच्या भागात काळा पडदा हळूहळू विरघळतो
          .to(
            ".preloader-curtain",
            { opacity: 0, duration: 0.5, ease: "none" },
            "zoom+=0.7",
          )
          .to(".preloader-line", { opacity: 0, duration: 0.3 }, "zoom+=0.6")
          // photo वर hero सारखाच dark gradient येतो, म्हणजे hero शी जोड दिसत नाही
          .to(
            ".preloader-shade",
            { opacity: 1, duration: 0.6, ease: "none" },
            "zoom+=0.6",
          )
          .to(
            ".preloader-tint",
            { opacity: 0, duration: 0.6, ease: "none" },
            "zoom+=0.6",
          )
          .to(
            ".preloader-image",
            { filter: "brightness(1)", duration: 0.6, ease: "none" },
            "zoom+=0.6",
          )
          // शेवटी preloader अलगद फिका होतो आणि खालचा खरा hero दिसतो
          .to(
            ".preloader",
            { opacity: 0, duration: 0.6, ease: "power1.inOut" },
            "zoom+=1.2",
          )
          .set(".preloader", { display: "none" })
          .addLabel("reveal", "zoom+=1.1")
          .from(".hero-image", { scale: 1.2, duration: 2 }, "reveal")
          .from(
            ".site-header",
            { y: -30, opacity: 0, duration: 0.7 },
            "reveal+=0.3",
          )
          .from(
            ".hero-label",
            { y: 20, opacity: 0, duration: 0.6 },
            "reveal+=0.35",
          )
          // Headline: प्रत्येक ओळ खालून "mask" मधून वर येते
          .from(
            ".hero-line",
            { yPercent: 115, duration: 1.1, stagger: 0.12, ease: "power4.out" },
            "reveal+=0.4",
          )
          .from(
            ".hero-description",
            { y: 24, opacity: 0, duration: 0.7 },
            "-=0.6",
          )
          .from(".hero-actions", { y: 20, opacity: 0, duration: 0.6 }, "-=0.5")
          .from(".hero-stats", { y: 20, opacity: 0, duration: 0.6 }, "-=0.4");

        // Photo load झाल्यावरच intro सुरू करतो, म्हणजे अक्षरं रिकामी दिसत नाहीत.
        // Photo यायला उशीर झाला तरी 2.5 second नंतर intro सुरू होतोच.
        const introImage =
          mainRef.current?.querySelector<HTMLImageElement>(".preloader-image");
        const startIntro = () => intro.play();

        if (!introImage || introImage.complete) {
          startIntro();
        } else {
          introImage.addEventListener("load", startIntro, { once: true });
          introImage.addEventListener("error", startIntro, { once: true });
          gsap.delayedCall(2.5, startIntro);
        }

        // 3) Navbar: थोडं scroll केल्यावर dark background येतो
        gsap.to(".site-header", {
          backgroundColor: "rgba(16, 21, 20, 0.88)",
          backdropFilter: "blur(12px)",
          duration: 0.3,
          scrollTrigger: {
            start: 80,
            end: "max",
            toggleActions: "play none none reverse",
          },
        });

        // 4) HERO parallax: scroll करताना photo हळू सरकतो आणि text वर जाऊन फिका होतो
        gsap.to(".hero-image", {
          yPercent: 14,
          ease: "none",
          scrollTrigger: {
            trigger: ".hero-section",
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });

        gsap.to(".hero-content", {
          y: -80,
          opacity: 0,
          ease: "none",
          scrollTrigger: {
            trigger: ".hero-section",
            start: "top top",
            end: "75% top",
            scrub: true,
          },
        });

        // Marquee: मोठे शब्द scroll प्रमाणे आडवे सरकतात
        gsap.fromTo(
          ".marquee-track",
          { xPercent: 0 },
          {
            xPercent: -35,
            ease: "none",
            scrollTrigger: {
              trigger: ".marquee",
              start: "top bottom",
              end: "bottom top",
              scrub: 0.6,
            },
          },
        );

        // 5) reveal-up: section दिसायला लागल्यावर खालून वर येतो
        gsap.utils.toArray<HTMLElement>(".reveal-up").forEach((element) => {
          gsap.from(element, {
            y: 60,
            opacity: 0,
            duration: 0.9,
            ease: "power3.out",
            scrollTrigger: {
              trigger: element,
              start: "top 85%",
              toggleActions: "play none none reverse",
            },
          });
        });

        // 6) reveal-img: photo खालून वर "उघडतो" (clip-path)
        gsap.utils.toArray<HTMLElement>(".reveal-img").forEach((element) => {
          gsap.fromTo(
            element,
            { clipPath: "inset(100% 0% 0% 0%)" },
            {
              clipPath: "inset(0% 0% 0% 0%)",
              duration: 1.3,
              ease: "power4.out",
              scrollTrigger: {
                trigger: element,
                start: "top 85%",
                toggleActions: "play none none reverse",
              },
            },
          );
        });

        // 7) parallax-img: frame च्या आत photo scroll प्रमाणे हळू वर-खाली सरकतो
        gsap.utils.toArray<HTMLElement>(".parallax-img").forEach((image) => {
          gsap.fromTo(
            image,
            { yPercent: -8, scale: 1.2 },
            {
              yPercent: 8,
              scale: 1.2,
              ease: "none",
              scrollTrigger: {
                trigger: image.parentElement,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            },
          );
        });

        // 8) Features: छोटा photo वेगळ्या speed ने सरकतो, list एकामागून एक येते
        gsap.fromTo(
          ".float-photo",
          { y: 70 },
          {
            y: -40,
            ease: "none",
            scrollTrigger: {
              trigger: ".features-media",
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          },
        );

        gsap.from(".feature-item", {
          x: 40,
          opacity: 0,
          duration: 0.7,
          stagger: 0.15,
          ease: "power3.out",
          scrollTrigger: {
            trigger: ".feature-list",
            start: "top 82%",
            toggleActions: "play none none reverse",
          },
        });

        // 9) Tenant section: photo डावीकडून, form उजवीकडून येतो
        // Keep the auth form visible on mobile even when smooth scrolling lands
        // before ScrollTrigger has refreshed its positions.
        if (window.matchMedia("(min-width: 768px)").matches) {
          gsap.from(".slide-left", {
            x: -60,
            opacity: 0,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: ".auth-grid",
              start: "top 88%",
              once: true,
            },
          });

          gsap.from(".slide-right", {
            x: 60,
            opacity: 0,
            duration: 0.8,
            ease: "power3.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: ".auth-grid",
              start: "top 88%",
              once: true,
            },
          });

          gsap.from(".portal-point", {
            y: 16,
            opacity: 0,
            duration: 0.5,
            stagger: 0.1,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: ".auth-grid",
              start: "top 82%",
              once: true,
            },
          });
        }

        // 10) CTA: scroll करताना photo zoom-out होतो, text एकामागून एक येतो
        gsap.fromTo(
          ".cta-image",
          { scale: 1.35 },
          {
            scale: 1,
            ease: "none",
            scrollTrigger: {
              trigger: ".cta-section",
              start: "top bottom",
              end: "bottom top",
              scrub: true,
            },
          },
        );

        gsap.from(".cta-item", {
          y: 40,
          opacity: 0,
          duration: 0.8,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: ".cta-section",
            start: "top 70%",
            toggleActions: "play none none reverse",
          },
        });

        // 11) Footer columns
        gsap.from(".footer-col", {
          y: 30,
          opacity: 0,
          duration: 0.7,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: ".footer-grid",
            start: "top 92%",
          },
        });
      }, mainRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  // GSAP: property cards.
  // Cards API चा data आल्यावरच तयार होतात, म्हणून हा effect वेगळा ठेवला आहे.
  // (आधीच्या code मध्ये cards तयार होण्याआधीच animation चालत होती, त्यामुळे ती दिसत नव्हती.)
  useEffect(() => {
    if (!mainRef.current || propertiesLoading || properties.length === 0)
      return;

    const mm = gsap.matchMedia();

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        // Cards screen वर येतील तसे row-row ने दिसतात
        gsap.set(".property-card", { y: 60, opacity: 0 });

        ScrollTrigger.batch(".property-card", {
          start: "top 90%",
          once: true,
          onEnter: (cards) =>
            gsap.to(cards, {
              y: 0,
              opacity: 1,
              duration: 0.8,
              stagger: 0.12,
              ease: "power3.out",
            }),
        });

        // Cards आल्यामुळे page ची उंची बदलते, म्हणून बाकी triggers पुन्हा मोजायला सांगतो
        ScrollTrigger.refresh();
      }, mainRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, [propertiesLoading, properties.length]);

  // Search किंवा sort बदलल्यावर: cards लगेच दिसावेत आणि page ची उंची बदलल्यामुळे
  // GSAP ने scroll positions पुन्हा मोजावेत.
  const filterTouched = useRef(false);

  useEffect(() => {
    // पहिल्यांदा (page load वेळी) काही करायचं नाही; फक्त user ने filter वापरल्यावर
    if (!filterTouched.current) {
      filterTouched.current = true;
      return;
    }

    gsap.set(".property-card", { opacity: 1, y: 0 });
    ScrollTrigger.refresh();
  }, [query, sort]);

  // ExploreSection mount/unmount झाल्यावर page ची उंची बदलते, म्हणून ScrollTrigger पुन्हा मोजतो
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
    });
    return () => cancelAnimationFrame(id);
  }, [exploreProperty]);

  // Card वरचं "Register as Tenant": तीच property form मध्ये आधीच निवडून register tab उघडतो
  const registerForProperty = (propertyName: string) => {
    setReg((prev) => ({ ...prev, propertyName }));
    setTab("register");
    setMsg("");
    scrollToAuth();
  };

  // Property card वरचं "Explore floors": ती property Explore section ला देतो आणि तिथे scroll करतो.
  // FIX 2: ExploreSection `key` मुळे नव्याने render होतो, म्हणून render झाल्यावरच scroll करतो
  // (दोन animation frames थांबून), नाहीतर scroll ची जागा चुकते.
  const exploreFloors = (property: Property) => {
    setExploreProperty(property);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document
          .getElementById("explore")
          ?.scrollIntoView({ behavior: "smooth" }),
      ),
    );
  };

  // Explore section मधलं "Register for A-702": register tab उघडतो आणि unit नंबर form मध्ये भरतो.
  // खरी property निवडलेली असेल तर तिचं नावही भरतो; नमुना building असेल तर property tenant ने निवडायची.
  const registerForUnit = (unitId: string, propertyName: string | null) => {
    setReg((prev) => ({
      ...prev,
      unit: unitId,
      propertyName: propertyName ?? prev.propertyName,
    }));
    setTab("register");
    setMsg("");
    scrollToAuth();
  };

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg("");
    setSuccess(false);
    setLoading(true);

    try {
      const res = await api.post<{
        access_token?: string;
        accessToken?: string;
        user: {
          id?: string;
          _id?: string;
          name?: string;
          email?: string;
          role: string;
        };
      }>("/auth/login", {
        email,
        password,
      });

      if (res.user.role !== "tenant") {
        setMsg("This is the Tenant Login.");
        return;
      }

      const token = res.access_token || res.accessToken;
      if (!token) {
        throw new Error("Login token not received.");
      }

      localStorage.setItem("access_token", token);
      localStorage.setItem("user", JSON.stringify(res.user));
      router.push("/tenant-dashboard");
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg("");
    setSuccess(false);
    setLoading(true);

    try {
      await api.post("/auth/register-tenant", reg);

      setSuccess(true);
      setMsg("Registration successful! Please log in after admin approval.");

      setTab("login");
      setEmail(reg.email);
      setPassword("");
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const scrollToProperties = () => {
    document.getElementById("properties")?.scrollIntoView({
      behavior: "smooth",
    });
  };

  const scrollToAuth = () => {
    document.getElementById("tenant-access")?.scrollIntoView({
      behavior: "smooth",
    });
  };

  return (
    <main
      ref={mainRef}
      className="min-h-screen overflow-x-clip bg-[#F7F4EF] text-[#1C2321] selection:bg-[#1F4D3F]/20"
    >
      {/* Preloader: page उघडताना दिसणारा पडदा.
          रचना (खालून वर): 1) real estate photo  2) काळा पडदा, ज्यावर पांढरी अक्षरं आहेत.
          "mix-blend-multiply" मुळे पांढरा भाग transparent होतो, म्हणून अक्षरांच्या आतून photo दिसतो.
          पडदा एकदाच काढून GPU वर मोठा केला जातो (will-change-transform), त्यामुळे zoom smooth राहतो.
          "Reduce motion" चालू असेल तर हा दिसतच नाही (motion-reduce:hidden). */}
      <div
        className="preloader fixed inset-0 isolate z-[100] overflow-hidden bg-[#B08D57] motion-reduce:hidden"
        aria-hidden="true"
      >
        {/* Hero photo सुरुवातीला 1.2 scale वर असतो, म्हणून इथेही तोच scale ठेवला आहे */}
        <img
          src={PHOTOS.hero}
          alt=""
          className="preloader-image absolute inset-0 h-full w-full scale-[1.2] object-cover brightness-125"
        />
        {/* हलका cream थर: photo चा भाग गडद असला तरी प्रत्येक अक्षर स्पष्ट दिसतं. Zoom वेळी हा निघून जातो. */}
        <div className="preloader-tint absolute inset-0 bg-[#F3E6C8]/50" />
        <div className="preloader-shade absolute inset-0 bg-gradient-to-t from-[#101514] via-[#101514]/55 to-[#101514]/35 opacity-0" />

        <div className="preloader-curtain absolute inset-0 flex items-center justify-center bg-black mix-blend-multiply will-change-transform">
          <p
            className={`${display.className} whitespace-nowrap text-center text-[21vw] font-semibold italic leading-none text-white sm:text-[11vw]`}
          >
            Ren<span className="preloader-target">t</span>D
          </p>
        </div>

        <span className="preloader-line absolute bottom-0 left-0 h-[2px] w-full origin-left scale-x-0 bg-[#B08D57]" />
      </div>

      {/* ================= HERO (full-screen photo) ================= */}
      <section
        id="home"
        className="hero-section relative flex min-h-[100svh] flex-col overflow-hidden bg-[#1C2321] text-white"
      >
        <img
          src={PHOTOS.hero}
          alt="Modern apartment building with glass balconies at dusk"
          className="hero-image absolute inset-0 h-full w-full object-cover"
        />
        {/* Photo वर text नीट वाचता यावा म्हणून dark gradient */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#101514] via-[#101514]/55 to-[#101514]/35" />

        {/* NAVBAR */}
        <header className="site-header fixed inset-x-0 top-0 z-50">
          <nav className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4 sm:px-6 lg:px-10">
            <a
              href="#home"
              className="flex min-w-0 items-center gap-2.5 sm:gap-3"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#1F4D3F] sm:h-10 sm:w-10">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  <path
                    d="M3 11L12 4L21 11V20H14V14H10V20H3V11Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span
                className={`${display.className} whitespace-nowrap text-xl font-medium tracking-tight sm:text-2xl`}
              >
                RentD
              </span>
            </a>

            <div className="hidden items-center gap-9 md:flex">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="text-sm text-white/75 transition hover:text-white"
                >
                  {link.label}
                </a>
              ))}
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <button
                onClick={scrollToAuth}
                className="whitespace-nowrap rounded-full bg-white px-4 py-2 text-xs font-semibold sm:px-5 sm:py-2.5 sm:text-sm text-[#1C2321] transition hover:bg-[#F7F4EF]"
              >
                Tenant Login
              </button>

              {/* Hamburger button: फक्त mobile वर दिसतं */}
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/30 text-white sm:h-10 sm:w-10 md:hidden"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5"
                  aria-hidden="true"
                >
                  {menuOpen ? (
                    <path
                      d="M6 6l12 12M18 6L6 18"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  ) : (
                    <path
                      d="M4 8h16M4 16h16"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  )}
                </svg>
              </button>
            </div>
          </nav>

          {/* Mobile menu: link वर click केल्यावर menu बंद होतो */}
          {menuOpen && (
            <div
              id="mobile-menu"
              className="border-t border-white/10 bg-[#101514]/95 px-6 pb-6 pt-2 backdrop-blur-xl md:hidden"
            >
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className={`${display.className} block border-b border-white/10 py-4 text-2xl text-white`}
                >
                  {link.label}
                </a>
              ))}
            </div>
          )}
        </header>

        {/* HERO TEXT */}
        <div className="hero-content relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-end px-6 pb-8 pt-24 sm:pb-12 sm:pt-28 lg:px-10 lg:pb-16">
          <p className="hero-label text-xs font-semibold uppercase tracking-[4px] text-white/70">
            Your property, your comfort
          </p>

          <h1
            className={`${display.className} hero-title mt-4 max-w-4xl text-[44px] font-normal sm:mt-5 leading-[1.05] tracking-tight sm:text-7xl lg:text-[88px]`}
          >
            {/* प्रत्येक ओळ overflow-hidden मध्ये आहे, म्हणून ती खालून वर येताना "mask" झाल्यासारखी दिसते */}
            <span className="block overflow-hidden pb-[0.1em]">
              <span className="hero-line block">Find a place</span>
            </span>
            <span className="-mt-[0.1em] block overflow-hidden pb-[0.16em]">
              <span className="hero-line block">
                to call{" "}
                <em className="font-normal italic text-[#E6D3A8]">home.</em>
              </span>
            </span>
          </h1>

          <p className="hero-description mt-5 max-w-xl text-sm leading-7 text-white/80 sm:mt-7 sm:text-lg sm:leading-8">
            Discover comfortable living spaces, explore available properties,
            and manage your rental journey with one simple platform.
          </p>

          <div className="hero-actions mt-7 flex flex-wrap items-center gap-3 sm:mt-9 sm:gap-4">
            <button
              onClick={scrollToProperties}
              className="group flex items-center gap-3 rounded-full bg-[#F7F4EF] py-1.5 pl-5 pr-1.5 text-sm font-semibold text-[#1C2321] transition hover:bg-white sm:gap-4 sm:py-2 sm:pl-7 sm:pr-2"
            >
              Explore Properties
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1C2321] text-white transition duration-300 group-hover:rotate-45 group-hover:bg-[#B08D57]">
                ↗
              </span>
            </button>

            <button
              onClick={scrollToAuth}
              className="rounded-full border border-white/40 bg-white/10 px-5 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 sm:px-7 sm:py-4"
            >
              Get Started
            </button>
          </div>

          {/* FIX 3: <dt> (नाव) आधी, <dd> (आकडा) नंतर, हाच बरोबर HTML क्रम आहे.
              flex-col-reverse मुळे screen वर आकडा वर आणि नाव खाली दिसतं, म्हणजे दिसणं आधीसारखंच. */}
          <dl className="hero-stats mt-8 grid max-w-2xl grid-cols-3 gap-4 border-t border-white/20 pt-5 sm:mt-14 sm:gap-6 sm:pt-7">
            <div className="flex flex-col-reverse">
              <dt className="mt-1 text-xs text-white/60">Listed Properties</dt>
              <dd className={`${display.className} text-2xl sm:text-4xl`}>
                {propertiesLoading ? "—" : properties.length}
              </dd>
            </div>
            <div className="flex flex-col-reverse">
              <dt className="mt-1 text-xs text-white/60">Tenant Access</dt>
              <dd className={`${display.className} text-2xl sm:text-4xl`}>
                24/7
              </dd>
            </div>
            <div className="flex flex-col-reverse">
              <dt className="mt-1 text-xs text-white/60">Digital Experience</dt>
              <dd className={`${display.className} text-2xl sm:text-4xl`}>
                100%
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* ================= MARQUEE (मोठे फिरणारे शब्द) ================= */}
      <div
        className="marquee overflow-hidden border-b border-[#1C2321]/10 py-8 sm:py-10"
        aria-hidden="true"
      >
        <div
          className={`${display.className} marquee-track flex w-max items-center gap-10 whitespace-nowrap text-5xl italic text-[#1C2321]/15 sm:text-7xl`}
        >
          {[...MARQUEE_WORDS, ...MARQUEE_WORDS, ...MARQUEE_WORDS].map(
            (word, index) => (
              <span key={index} className="flex items-center gap-10">
                {word}
                <span className="h-2 w-2 rounded-full bg-[#B08D57]" />
              </span>
            ),
          )}
        </div>
      </div>

      {/* ================= FEATURES (photos + numbered list) ================= */}
      <section
        id="features"
        className="mx-auto max-w-7xl px-6 py-24 lg:px-10 lg:py-32"
      >
        <div className="grid grid-cols-1 items-center gap-16 lg:grid-cols-2">
          {/* दोन photos एकमेकांवर overlap होतात */}
          <div className="features-media relative pb-12 pr-10 sm:pr-20">
            <div className="reveal-img aspect-[4/5] overflow-hidden rounded-[28px]">
              <img
                src={PHOTOS.livingRoom}
                alt="Tidy, sunlit living room with a sofa and bookshelves"
                loading="lazy"
                className="parallax-img h-full w-full object-cover"
              />
            </div>
            <img
              src={PHOTOS.sofa}
              alt="Grey loveseat beside a wooden table in a bright apartment"
              loading="lazy"
              className="float-photo absolute bottom-0 right-0 aspect-square w-[46%] rounded-[22px] border-[6px] border-[#F7F4EF] object-cover shadow-xl shadow-black/10"
            />
          </div>

          <div>
            <div className="reveal-up">
              <p className="text-xs font-semibold uppercase tracking-[4px] text-[#8C6D3F]">
                Why RentD
              </p>
              <h2
                className={`${display.className} mt-4 text-4xl font-normal leading-tight tracking-tight sm:text-5xl`}
              >
                Everything you need,{" "}
                <span className="italic text-[#1F4D3F]">in one place.</span>
              </h2>
            </div>

            <ol className="feature-list mt-10 divide-y divide-[#1C2321]/10 border-y border-[#1C2321]/10">
              {FEATURES.map((feature, index) => (
                <li
                  key={feature.title}
                  className="feature-item flex gap-6 py-7"
                >
                  <span
                    className={`${display.className} text-2xl text-[#8C6D3F]`}
                  >
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold">{feature.title}</h3>
                    <p className="mt-2 text-sm leading-7 text-[#1C2321]/65">
                      {feature.desc}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* ================= GALLERY (आडवं scroll होणारं) =================
          मोठ्या screen वर: GSAP section pin करतो आणि photos आडवे सरकवतो.
          Mobile वर: बोटाने आडवं swipe करता येतं (overflow-x-auto). */}
      <section className="gallery-section overflow-hidden bg-[#1C2321] py-24 text-white lg:flex lg:h-screen lg:flex-col lg:justify-center lg:py-0">
        <div className="mx-auto flex w-full max-w-7xl flex-col justify-between gap-4 px-6 sm:flex-row sm:items-end lg:px-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[4px] text-[#B08D57]">
              Inside
            </p>
            <h2
              className={`${display.className} mt-4 text-4xl font-normal tracking-tight sm:text-5xl`}
            >
              Spaces made for{" "}
              <span className="italic text-[#E6D3A8]">everyday living.</span>
            </h2>
          </div>
          <p className="text-xs uppercase tracking-[3px] text-white/45">
            <span className="lg:hidden">Swipe →</span>
            <span className="hidden lg:inline">Keep scrolling →</span>
          </p>
        </div>

        <div className="mt-12 overflow-x-auto lg:overflow-visible">
          <div className="gallery-track flex w-max items-stretch gap-6 px-6 lg:px-10">
            {GALLERY.map((item, index) => (
              <figure
                key={item.title}
                className="w-[78vw] shrink-0 sm:w-[46vw] lg:w-[36vw]"
              >
                <div className="group aspect-[4/3] overflow-hidden rounded-[22px] bg-white/5">
                  <img
                    src={item.src}
                    alt={item.alt}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  />
                </div>
                <figcaption className="mt-4 flex items-baseline justify-between">
                  <span className={`${display.className} text-2xl`}>
                    {item.title}
                  </span>
                  <span className="text-xs tracking-[2px] text-white/45">
                    {String(index + 1).padStart(2, "0")} /{" "}
                    {String(GALLERY.length).padStart(2, "0")}
                  </span>
                </figcaption>
              </figure>
            ))}

            {/* शेवटचं card: properties कडे घेऊन जातं */}
            <div className="flex w-[78vw] shrink-0 flex-col justify-between rounded-[22px] border border-white/15 p-8 sm:w-[46vw] lg:w-[28vw]">
              <p
                className={`${display.className} text-3xl leading-tight sm:text-4xl`}
              >
                Seen enough?{" "}
                <span className="italic text-[#E6D3A8]">Find yours.</span>
              </p>
              <button
                onClick={scrollToProperties}
                className="group mt-10 flex w-fit items-center gap-4 rounded-full bg-[#F7F4EF] py-2 pl-6 pr-2 text-sm font-semibold text-[#1C2321] transition hover:bg-white"
              >
                View properties
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1C2321] text-white transition duration-300 group-hover:rotate-45 group-hover:bg-[#B08D57]">
                  ↗
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================= PROPERTIES ================= */}
      <section id="properties" className="bg-white py-24 lg:py-32">
        <div className="mx-auto max-w-7xl px-6 lg:px-10">
          <div className="reveal-up mb-12 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[4px] text-[#8C6D3F]">
                Explore our listings
              </p>
              <h2
                className={`${display.className} mt-4 text-4xl font-normal tracking-tight sm:text-5xl`}
              >
                Available{" "}
                <span className="italic text-[#1F4D3F]">properties.</span>
              </h2>
              <p className="mt-4 text-sm text-[#1C2321]/65">
                Discover your next home from our available listings.
              </p>
            </div>

            {!propertiesLoading && (
              <p className="text-sm text-[#1C2321]/65">
                <span className="font-semibold text-[#1C2321]">
                  {visibleProperties.length === properties.length
                    ? properties.length
                    : `${visibleProperties.length} of ${properties.length}`}
                </span>{" "}
                {properties.length === 1 ? "property" : "properties"} listed
              </p>
            )}
          </div>

          {/* Search आणि sort: properties असतील तेव्हाच दिसतं */}
          {!propertiesLoading && properties.length > 0 && (
            <div className="mb-10 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <label htmlFor="property-search" className="sr-only">
                  Search properties by name or location
                </label>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#1C2321]/45"
                  aria-hidden="true"
                >
                  <circle
                    cx="11"
                    cy="11"
                    r="7"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                  <path
                    d="M20 20l-3.5-3.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                <input
                  id="property-search"
                  type="search"
                  placeholder="Search by property name or location"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full rounded-full border border-[#1C2321]/15 bg-[#F7F4EF] py-3.5 pl-12 pr-5 text-sm outline-none transition placeholder:text-[#1C2321]/40 focus:border-[#1F4D3F] focus:ring-4 focus:ring-[#1F4D3F]/10"
                />
              </div>

              <div>
                <label htmlFor="property-sort" className="sr-only">
                  Sort properties
                </label>
                <select
                  id="property-sort"
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortOption)}
                  className="w-full rounded-full border border-[#1C2321]/15 bg-[#F7F4EF] px-5 py-3.5 text-sm outline-none transition focus:border-[#1F4D3F] focus:ring-4 focus:ring-[#1F4D3F]/10 sm:w-56"
                >
                  <option value="default">Sort: Default</option>
                  <option value="rent-low">Rent: Low to High</option>
                  <option value="rent-high">Rent: High to Low</option>
                </select>
              </div>
            </div>
          )}

          {propertiesLoading ? (
            <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((item) => (
                <div key={item} className="animate-pulse">
                  <div className="aspect-[4/3] rounded-[22px] bg-[#1C2321]/[0.07]" />
                  <div className="mt-5 h-5 w-2/3 rounded bg-[#1C2321]/[0.07]" />
                  <div className="mt-3 h-4 w-1/2 rounded bg-[#1C2321]/[0.07]" />
                </div>
              ))}
            </div>
          ) : properties.length === 0 ? (
            <div className="relative overflow-hidden rounded-[28px]">
              <img
                src={PHOTOS.lounge}
                alt=""
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-[#101514]/65" />
              <div className="relative px-6 py-24 text-center text-white">
                <h3 className={`${display.className} text-3xl`}>
                  No properties available
                </h3>
                <p className="mt-3 text-sm text-white/75">
                  Please check back later for new listings.
                </p>
              </div>
            </div>
          ) : visibleProperties.length === 0 ? (
            <div className="rounded-[28px] border border-[#1C2321]/10 bg-[#F7F4EF] px-6 py-20 text-center">
              <h3 className={`${display.className} text-3xl`}>
                No properties match your search
              </h3>
              <p className="mt-3 text-sm text-[#1C2321]/60">
                Try a different name or location.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setSort("default");
                }}
                className="mt-6 rounded-full bg-[#1F4D3F] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#183D32]"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="property-grid grid grid-cols-1 gap-x-7 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
              {visibleProperties.map((property, index) => {
                // Property चा स्वतःचा photo असेल तर तो, नाहीतर stock photo.
                // मूळ यादीतला क्रमांक वापरतो, म्हणजे search/sort केल्यावर photo बदलत नाही.
                const hasOwnPhoto = Boolean(property.image);
                const photoIndex = Math.max(properties.indexOf(property), 0);
                const cardPhoto =
                  resolveImageUrl(property.image) ||
                  PROPERTY_PHOTOS[photoIndex % PROPERTY_PHOTOS.length];

                return (
                  <article
                    key={property._id || index}
                    className="property-card group min-w-0"
                  >
                    <div className="relative aspect-[4/3] overflow-hidden rounded-[22px] bg-[#1C2321]/[0.07]">
                      <img
                        src={cardPhoto}
                        alt={hasOwnPhoto ? property.name : ""}
                        loading="lazy"
                        className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                        onError={
                          hasOwnPhoto
                            ? (event) => {
                              event.currentTarget.onerror = null;
                              event.currentTarget.src =
                                PROPERTY_PHOTOS[
                                photoIndex % PROPERTY_PHOTOS.length
                                ];
                            }
                            : undefined
                        }
                      />
                      <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#1F4D3F]">
                        Listed
                      </span>
                      {!hasOwnPhoto && (
                        <span className="absolute bottom-3 right-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] text-white/90 backdrop-blur-sm">
                          Representative image
                        </span>
                      )}
                    </div>

                    <div className="pt-5">
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <h3
                            className={`${display.className} truncate text-2xl`}
                          >
                            {property.name}
                          </h3>
                          <p className="mt-1 flex items-center gap-1.5 text-sm text-[#1C2321]/60">
                            <svg
                              viewBox="0 0 24 24"
                              fill="none"
                              className="h-4 w-4 shrink-0"
                              aria-hidden="true"
                            >
                              <path
                                d="M12 21s7-6.2 7-11a7 7 0 10-14 0c0 4.8 7 11 7 11z"
                                stroke="currentColor"
                                strokeWidth="1.6"
                              />
                              <circle
                                cx="12"
                                cy="10"
                                r="2.5"
                                stroke="currentColor"
                                strokeWidth="1.6"
                              />
                            </svg>
                            <span className="truncate">
                              {property.location || "Location not specified"}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-[#1C2321]/10 pt-4">
                        <p className="text-sm text-[#1C2321]/65">
                          <span className="font-semibold text-[#1C2321]">
                            {property.units ?? "—"}
                          </span>{" "}
                          total units
                        </p>
                        <button
                          onClick={() => registerForProperty(property.name)}
                          className="text-sm font-semibold text-[#1F4D3F] underline-offset-4 transition hover:underline"
                        >
                          Register as Tenant →
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => exploreFloors(property)}
                        className="mt-4 flex w-full items-center justify-between rounded-full border border-[#1C2321]/15 px-5 py-3 text-sm font-semibold text-[#1C2321] transition hover:border-[#1F4D3F] hover:bg-[#1F4D3F] hover:text-white"
                      >
                        Explore floors
                        <span aria-hidden="true">↗</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* ================= EXPLORE: मजला निवडा -> unit पहा -> register =================
          याचा पूर्ण code components/ExploreSection.tsx मध्ये आहे. */}
      {/* key बदलल्यावर section नव्याने सुरू होतो, म्हणजे दुसरी property निवडल्यावर
          आधीचा निवडलेला मजला / unit राहत नाही. */}
      {exploreProperty && (
        <ExploreSection
          key={exploreProperty._id ?? exploreProperty.name}
          property={exploreProperty}
          onRegisterAction={registerForUnit}
        />
      )}

      {/* ================= TENANT LOGIN / REGISTER ================= */}
      <section
        id="tenant-access"
        className="mx-auto max-w-7xl px-6 py-24 lg:px-10 lg:py-32"
      >
        <div className="auth-grid grid grid-cols-1 items-stretch gap-8 lg:grid-cols-2">
          {/* डावी बाजू: photo वर माहिती */}
          <div className="slide-left relative flex min-h-[460px] flex-col justify-end overflow-hidden rounded-[28px] p-8 text-white sm:p-12">
            <img
              src={PHOTOS.chair}
              alt="Armchair in a calm, warmly lit corner of a home"
              loading="lazy"
              className="parallax-img absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#101514] via-[#101514]/60 to-[#101514]/10" />

            <div className="relative">
              <p className="text-xs font-semibold uppercase tracking-[4px] text-white/70">
                Tenant portal
              </p>
              <h2
                className={`${display.className} mt-4 text-4xl font-normal leading-tight sm:text-5xl`}
              >
                Your home. Your space.{" "}
                <span className="italic text-[#E6D3A8]">Your dashboard.</span>
              </h2>
              <p className="mt-5 max-w-md text-sm leading-7 text-white/80">
                Access your personal tenant account. Log in to continue your
                rental journey or register to request access to your property.
              </p>

              <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                {PORTAL_POINTS.map((item) => (
                  <li
                    key={item}
                    className="portal-point flex items-center gap-3 text-sm text-white/90"
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] text-[#1F4D3F]">
                      ✓
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* उजवी बाजू: login / register form */}
          <div className="slide-right rounded-[28px] border border-[#1C2321]/10 bg-white p-6 shadow-xl shadow-[#1C2321]/5 sm:p-10">
            <h3 className={`${display.className} text-3xl`}>
              {tab === "login" ? "Welcome back." : "Create your account."}
            </h3>
            <p className="mt-2 text-sm text-[#1C2321]/60">
              {tab === "login"
                ? "Enter your details to access your account."
                : "Register to request tenant portal access."}
            </p>

            <div className="mt-7 grid grid-cols-2 rounded-full bg-[#F7F4EF] p-1">
              <button
                type="button"
                onClick={() => {
                  setTab("login");
                  setMsg("");
                }}
                className={`rounded-full py-2.5 text-sm font-semibold transition ${tab === "login"
                    ? "bg-[#1F4D3F] text-white shadow"
                    : "text-[#1C2321]/60 hover:text-[#1C2321]"
                  }`}
              >
                Login
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab("register");
                  setMsg("");
                }}
                className={`rounded-full py-2.5 text-sm font-semibold transition ${tab === "register"
                    ? "bg-[#1F4D3F] text-white shadow"
                    : "text-[#1C2321]/60 hover:text-[#1C2321]"
                  }`}
              >
                Register
              </button>
            </div>

            {/* FIX 4: यशस्वी संदेशासाठी "status", चुकीसाठी "alert" (screen reader लगेच वाचतो) */}
            {msg && (
              <div
                role={success ? "status" : "alert"}
                className={`mt-5 rounded-xl border p-4 text-sm ${success
                    ? "border-green-700/20 bg-green-50 text-green-800"
                    : "border-red-700/20 bg-red-50 text-red-700"
                  }`}
              >
                {msg}
              </div>
            )}

            {tab === "login" ? (
              <form onSubmit={handleLogin} className="mt-6 space-y-5">
                <div>
                  <label htmlFor="login-email" className={labelClass}>
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    required
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className={labelClass}>
                    Password
                  </label>
                  <input
                    id="login-password"
                    required
                    type="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <button
                  disabled={loading}
                  type="submit"
                  className="w-full rounded-full bg-[#1F4D3F] py-4 text-sm font-semibold text-white transition hover:bg-[#183D32] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? "Please wait..." : "Sign In to Dashboard"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-name" className={labelClass}>
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      required
                      autoComplete="name"
                      placeholder="Your full name"
                      value={reg.name}
                      onChange={(e) => setReg({ ...reg, name: e.target.value })}
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-phone" className={labelClass}>
                      Phone Number
                    </label>
                    <input
                      id="reg-phone"
                      required
                      type="tel"
                      autoComplete="tel"
                      placeholder="Phone number"
                      value={reg.phone}
                      onChange={(e) =>
                        setReg({ ...reg, phone: e.target.value })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-email" className={labelClass}>
                    Email Address
                  </label>
                  <input
                    id="reg-email"
                    required
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={reg.email}
                    onChange={(e) => setReg({ ...reg, email: e.target.value })}
                    className={inputClass}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-property" className={labelClass}>
                      Select Property
                    </label>
                    <select
                      id="reg-property"
                      required
                      disabled={propertiesLoading || properties.length === 0}
                      value={reg.propertyName}
                      onChange={(e) =>
                        setReg({ ...reg, propertyName: e.target.value })
                      }
                      className={inputClass}
                    >
                      <option value="">Select a property</option>
                      {properties.map((p, i) => (
                        <option key={p._id || i} value={p.name}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="reg-unit" className={labelClass}>
                      Unit Number
                    </label>
                    <input
                      id="reg-unit"
                      required
                      placeholder="Example: Flat 101"
                      value={reg.unit}
                      onChange={(e) => setReg({ ...reg, unit: e.target.value })}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-password" className={labelClass}>
                    Create Password
                  </label>
                  <input
                    id="reg-password"
                    required
                    type="password"
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Minimum 6 characters"
                    value={reg.password}
                    onChange={(e) =>
                      setReg({ ...reg, password: e.target.value })
                    }
                    className={inputClass}
                  />
                </div>

                <button
                  disabled={
                    loading || propertiesLoading || properties.length === 0
                  }
                  type="submit"
                  className="w-full rounded-full bg-[#1F4D3F] py-4 text-sm font-semibold text-white transition hover:bg-[#183D32] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? "Creating Account..." : "Create Tenant Account"}
                </button>
              </form>
            )}

            <p className="mt-7 border-t border-[#1C2321]/10 pt-6 text-center text-xs leading-6 text-[#1C2321]/55">
              Your account will be activated after administrator approval.
            </p>
          </div>
        </div>
      </section>

      {/* ================= CTA (photo background) ================= */}
      <section className="px-6 pb-24 lg:px-10">
        <div className="cta-section relative mx-auto max-w-7xl overflow-hidden rounded-[28px] text-center text-white">
          <img
            src={PHOTOS.window}
            alt=""
            loading="lazy"
            className="cta-image absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[#101514]/65" />

          <div className="relative px-6 py-24 sm:px-16 sm:py-28">
            <p className="cta-item text-xs font-semibold uppercase tracking-[4px] text-white/70">
              Start your journey
            </p>
            <h2
              className={`${display.className} cta-item mx-auto mt-5 max-w-3xl text-4xl font-normal leading-tight sm:text-6xl`}
            >
              Your next chapter starts with a place called home.
            </h2>
            <p className="cta-item mx-auto mt-5 max-w-xl text-sm leading-7 text-white/80">
              Explore available properties and get started with RentD today.
            </p>

            <button
              onClick={scrollToProperties}
              className="cta-item mt-9 rounded-full bg-white px-8 py-4 text-sm font-semibold text-[#1C2321] transition hover:bg-[#F7F4EF]"
            >
              Explore Properties
            </button>
          </div>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer id="contact" className="bg-[#1C2321] text-white">
        <div className="footer-grid mx-auto grid max-w-7xl grid-cols-1 gap-12 px-6 py-16 md:grid-cols-2 lg:grid-cols-3 lg:px-10">
          <div className="footer-col">
            <p className={`${display.className} text-3xl`}>RentD</p>
            <p className="mt-4 max-w-xs text-sm leading-7 text-white/60">
              Making property discovery and tenant management simpler, smarter,
              and more convenient.
            </p>
          </div>

          <div className="footer-col">
            <h3 className="text-sm font-semibold">Quick Links</h3>
            <div className="mt-5 flex flex-col gap-3 text-sm text-white/60">
              <a href="#home" className="transition hover:text-white">
                Home
              </a>
              <a href="#properties" className="transition hover:text-white">
                Properties
              </a>
              <a href="#features" className="transition hover:text-white">
                Features
              </a>
              <a href="#tenant-access" className="transition hover:text-white">
                Tenant Login
              </a>
            </div>
          </div>

          <div className="footer-col">
            <h3 className="text-sm font-semibold">Contact</h3>
            <div className="mt-5 space-y-3 text-sm text-white/60">
              <p>
                <a
                  href="mailto:support@astra-estate.in"
                  className="transition hover:text-white"
                >
                  support@astra-estate.in
                </a>
              </p>
              <p>
                <a
                  href="tel:+919876543210"
                  className="transition hover:text-white"
                >
                  +91 98765 43210
                </a>
              </p>
              <p>Navi Mumbai, Maharashtra</p>
            </div>
          </div>
        </div>

        <div className="border-t border-white/10 px-6 py-6 text-center text-xs text-white/45">
          © {year} RentD. All rights reserved.
        </div>
      </footer>
    </main>
  );
}
