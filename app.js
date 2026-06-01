gsap.registerPlugin(ScrollTrigger);

const lenis = new Lenis({
  duration: 1.15,
  lerp: 0.08,
  smoothWheel: true,
  wheelMultiplier: 0.9,
  touchMultiplier: 1.4,
  syncTouch: false,
});

lenis.on("scroll", ScrollTrigger.update);

gsap.ticker.add((time) => {
  lenis.raf(time * 1000);
});

gsap.ticker.lagSmoothing(0);

const cursorDot = document.querySelector(".cursor-dot");
const canUseCustomCursor = window.matchMedia(
  "(pointer: fine) and (prefers-reduced-motion: no-preference)",
).matches;

if (cursorDot && canUseCustomCursor) {
  document.documentElement.classList.add("has-custom-cursor");

  gsap.set(cursorDot, { xPercent: -50, yPercent: -50 });

  const cursorX = gsap.quickTo(cursorDot, "x", { duration: 0.28, ease: "power3.out" });
  const cursorY = gsap.quickTo(cursorDot, "y", { duration: 0.28, ease: "power3.out" });
  const activateCursor = () => cursorDot.classList.add("is-active");
  const deactivateCursor = () => cursorDot.classList.remove("is-active", "is-hovering");

  window.addEventListener("mousemove", (event) => {
    activateCursor();
    cursorX(event.clientX);
    cursorY(event.clientY);
  });
  window.addEventListener("mouseleave", deactivateCursor);

  gsap.utils.toArray("a, button, .bento-card, [data-cursor='magnetic']").forEach((target) => {
    target.addEventListener("mouseenter", () => cursorDot.classList.add("is-hovering"));
    target.addEventListener("mouseleave", () => cursorDot.classList.remove("is-hovering"));
  });
}

const hero = document.querySelector("#hero");

if (hero) {
  const heroTitle = hero.querySelector(".hero__title");
  const heroSubtitle = hero.querySelector(".hero__subtitle");
  const heroKicker = hero.querySelector(".hero__kicker");
  const heroAtmosphere = hero.querySelector(".hero__atmosphere");

  gsap.set(heroTitle, { scale: 0.96, willChange: "transform, opacity" });
  gsap.set([heroSubtitle, heroKicker], { willChange: "transform, opacity" });

  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: hero,
      start: "top top",
      end: "+=160%",
      scrub: true,
      pin: true,
      pinSpacing: false,
      anticipatePin: 1,
      invalidateOnRefresh: true,
    },
  })
    .to(
      heroTitle,
      {
        scale: 1.24,
        yPercent: -8,
        opacity: 0,
        letterSpacing: "0.48em",
        duration: 1,
      },
      0,
    )
    .to(heroSubtitle, { y: -42, opacity: 0, duration: 0.75 }, 0)
    .to(heroKicker, { y: -28, opacity: 0, duration: 0.6 }, 0)
    .to(hero, { "--hero-bg-opacity": 0.08, duration: 1 }, 0)
    .to(hero, { "--hero-glow-scale": 1.7, duration: 1 }, 0)
    .to(heroAtmosphere, { opacity: 0.08, duration: 0.9 }, 0.1);
}

const revealSection = document.querySelector("#reveal-section");

if (revealSection) {
  const revealWindow = revealSection.querySelector(".reveal-window");
  const revealVisual = revealSection.querySelector(".reveal-visual");
  const revealOrbs = revealSection.querySelectorAll(".reveal-visual__orb");

  gsap.set(revealWindow, {
    clipPath: "inset(42% 42% 42% 42%)",
    willChange: "clip-path",
  });
  gsap.set(revealVisual, { scale: 1.12, willChange: "transform" });

  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: revealSection,
      start: "top top",
      end: "+=140%",
      scrub: true,
      pin: true,
      anticipatePin: 1,
      invalidateOnRefresh: true,
    },
  })
    .to(
      revealWindow,
      {
        clipPath: "inset(0% 0% 0% 0%)",
        duration: 1,
      },
      0,
    )
    .to(revealVisual, { scale: 1, duration: 1 }, 0)
    .to(revealOrbs, { scale: 1.08, opacity: 0.86, stagger: 0.08, duration: 1 }, 0);
}


const bentoSection = document.querySelector("#bento-section");

if (bentoSection) {
  const bentoCards = gsap.utils.toArray(".bento-card", bentoSection);
  const leftCards = gsap.utils.toArray(".bento-card--left", bentoSection);
  const rightCards = gsap.utils.toArray(".bento-card--right", bentoSection);
  const centerCards = gsap.utils.toArray(".bento-card--center", bentoSection);

  gsap.set(bentoCards, { autoAlpha: 0, scale: 0.96, willChange: "transform, opacity" });

  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: bentoSection,
      start: "top 82%",
      end: "bottom top",
      scrub: 1,
      invalidateOnRefresh: true,
    },
  })
    .to(
      bentoCards,
      {
        autoAlpha: 1,
        scale: 1,
        stagger: { each: 0.08, from: "start" },
        duration: 0.28,
      },
      0,
    )
    .fromTo(
      leftCards,
      { y: 115 },
      { y: -135, stagger: { each: 0.08, from: "start" }, duration: 1 },
      0,
    )
    .fromTo(
      rightCards,
      { y: 58 },
      { y: -72, stagger: { each: 0.08, from: "end" }, duration: 1 },
      0,
    )
    .fromTo(centerCards, { y: 36 }, { y: -46, duration: 1 }, 0);
}


const metricsSection = document.querySelector("#metrics-section");

if (metricsSection) {
  const metricNumbers = gsap.utils.toArray(".metric-item__number", metricsSection);
  const metricLabels = gsap.utils.toArray(".metric-item__label", metricsSection);

  gsap.set(metricLabels, {
    autoAlpha: 0,
    x: (index, label) => (label.dataset.slide === "right" ? 72 : -72),
  });

  const metricsTimeline = gsap.timeline({
    scrollTrigger: {
      trigger: metricsSection,
      start: "top 80%",
      once: true,
    },
  });

  metricNumbers.forEach((numberElement) => {
    const counter = { value: 0 };
    const targetValue = Number(numberElement.dataset.target);

    metricsTimeline.to(
      counter,
      {
        value: targetValue,
        duration: 2,
        ease: "power2.out",
        onUpdate: () => {
          numberElement.textContent = Math.round(counter.value).toString();
        },
        onComplete: () => {
          numberElement.textContent = targetValue.toString();
        },
      },
      0,
    );
  });

  metricsTimeline.to(
    metricLabels,
    {
      autoAlpha: 1,
      x: 0,
      duration: 0.9,
      ease: "power2.out",
      stagger: 0.12,
    },
    0.08,
  );
}


window.addEventListener("load", () => {
  ScrollTrigger.refresh();
});
