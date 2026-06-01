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

const loader = document.querySelector("#loader");
const loaderPercentage = document.querySelector("#loader-percentage");
const webglCanvas = document.querySelector("#webgl-canvas");
const siteShell = document.querySelector(".site-shell");
const routeTransition = document.querySelector("#route-transition");

if (document.body.classList.contains("is-loading")) {
  lenis.stop();
}

const createLoaderField = (canvas) => {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });

  if (!gl) {
    return null;
  }

  const vertexSource = `
    attribute vec2 a_position;
    varying vec2 v_uv;

    void main() {
      v_uv = a_position * 0.5 + 0.5;
      gl_Position = vec4(a_position, 0.0, 1.0);
    }
  `;

  const fragmentSource = `
    precision highp float;

    uniform vec2 u_resolution;
    uniform float u_time;
    uniform float u_progress;
    uniform float u_exit;
    varying vec2 v_uv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);

      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float value = 0.0;
      float amplitude = 0.5;

      for (int i = 0; i < 5; i++) {
        value += amplitude * noise(p);
        p = mat2(1.62, 1.18, -1.18, 1.62) * p + 0.17;
        amplitude *= 0.5;
      }

      return value;
    }

    void main() {
      vec2 uv = v_uv;
      vec2 centered = uv - 0.5;
      centered.x *= u_resolution.x / u_resolution.y;

      float exitWave = smoothstep(0.0, 1.0, u_exit);
      float progressWave = smoothstep(0.0, 1.0, u_progress);
      float radius = length(centered);
      float angle = atan(centered.y, centered.x);
      float swirl = sin(angle * 3.0 + u_time * 0.22) * 0.045;
      vec2 flow = centered + normalize(centered + 0.0001) * exitWave * (0.32 + radius * 0.7);
      flow += vec2(cos(u_time * 0.18), sin(u_time * 0.14)) * 0.08;
      flow += vec2(swirl, -swirl) * (1.0 + exitWave * 2.0);

      float field = fbm(flow * 2.25 + u_time * 0.055);
      float silk = fbm(flow * 4.5 - u_time * 0.035 + field);
      float vignette = smoothstep(0.86, 0.18, radius);
      float reveal = smoothstep(0.05, 0.92, progressWave + field * 0.16);
      float glow = smoothstep(0.78, 0.18, abs(radius - 0.24 - silk * 0.08));

      vec3 black = vec3(0.006, 0.006, 0.007);
      vec3 amber = vec3(0.74, 0.56, 0.26);
      vec3 ivory = vec3(0.92, 0.86, 0.76);
      vec3 color = mix(black, amber, field * 0.58 + silk * 0.18);
      color = mix(color, ivory, glow * 0.18 * reveal);
      color *= vignette + 0.22;
      color += amber * progressWave * 0.05;
      color += ivory * exitWave * glow * 0.2;

      float alpha = mix(0.76, 1.0, reveal) * (1.0 - exitWave * 0.42);
      gl_FragColor = vec4(color, alpha);
    }
  `;

  const compileShader = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }

    return shader;
  };

  const vertexShader = compileShader(gl.VERTEX_SHADER, vertexSource);
  const fragmentShader = compileShader(gl.FRAGMENT_SHADER, fragmentSource);

  if (!vertexShader || !fragmentShader) {
    return null;
  }

  const program = gl.createProgram();
  gl.attachShader(program, vertexShader);
  gl.attachShader(program, fragmentShader);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn(gl.getProgramInfoLog(program));
    return null;
  }

  const positionBuffer = gl.createBuffer();
  const positionLocation = gl.getAttribLocation(program, "a_position");
  const resolutionLocation = gl.getUniformLocation(program, "u_resolution");
  const timeLocation = gl.getUniformLocation(program, "u_time");
  const progressLocation = gl.getUniformLocation(program, "u_progress");
  const exitLocation = gl.getUniformLocation(program, "u_exit");
  const uniforms = { progress: 0, exit: 0 };
  let frameId = 0;
  let startedAt = performance.now();

  gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const resize = () => {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.floor(window.innerWidth * pixelRatio);
    const height = Math.floor(window.innerHeight * pixelRatio);

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    gl.viewport(0, 0, width, height);
  };

  const render = (now) => {
    resize();
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
    gl.uniform1f(timeLocation, (now - startedAt) * 0.001);
    gl.uniform1f(progressLocation, uniforms.progress);
    gl.uniform1f(exitLocation, uniforms.exit);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    frameId = requestAnimationFrame(render);
  };

  frameId = requestAnimationFrame(render);
  window.addEventListener("resize", resize);

  return {
    setProgress(value) {
      uniforms.progress = gsap.utils.clamp(0, 1, value);
    },
    setExit(value) {
      uniforms.exit = gsap.utils.clamp(0, 1, value);
    },
    destroy() {
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", resize);
      gl.deleteBuffer(positionBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertexShader);
      gl.deleteShader(fragmentShader);
    },
  };
};

const loaderField = webglCanvas ? createLoaderField(webglCanvas) : null;

if (loader && loaderPercentage) {
  const loaderState = { progress: 0, exit: 0 };
  const loaderEmblem = loader.querySelector(".loader__emblem");
  const loaderText = loader.querySelectorAll(".loader__label, .loader__progress");

  gsap.set(siteShell, { autoAlpha: 0, y: 80, scale: 0.985, willChange: "transform, opacity" });
  gsap.set(loaderEmblem, { rotate: 0, scale: 0.94 });

  const finishLoading = () => {
    document.body.classList.remove("is-loading");
    lenis.start();
    ScrollTrigger.refresh();
  };

  gsap.timeline({ defaults: { ease: "power2.out" } })
    .to(loaderState, {
      progress: 100,
      duration: 2,
      ease: "power2.inOut",
      onUpdate: () => {
        const roundedProgress = Math.round(loaderState.progress);
        loaderPercentage.textContent = roundedProgress.toString().padStart(2, "0");
        loaderField?.setProgress(roundedProgress / 100);
      },
    })
    .to(loaderEmblem, { rotate: 45, scale: 1.12, opacity: 0, duration: 0.9, ease: "power3.inOut" }, "-=0.15")
    .to(loaderText, { y: -36, opacity: 0, duration: 0.75, stagger: 0.06 }, "<")
    .call(finishLoading, null, "<0.18")
    .to(loaderState, {
      exit: 1,
      duration: 1.15,
      ease: "power3.inOut",
      onUpdate: () => loaderField?.setExit(loaderState.exit),
    }, "<")
    .to(loader, { clipPath: "inset(0 50% 0 50%)", duration: 1.15, ease: "power4.inOut" }, "<")
    .to(webglCanvas, { scale: 1.22, opacity: 0, filter: "blur(18px)", duration: 1.15, ease: "power3.inOut" }, "<")
    .to(siteShell, { autoAlpha: 1, y: 0, scale: 1, duration: 1.2, ease: "power3.out" }, "<0.16")
    .set([loader, webglCanvas], { display: "none" })
    .call(() => loaderField?.destroy());
}

const cursorDot = document.querySelector(".cursor-dot");
const pointerState = {
  clientX: window.innerWidth / 2,
  clientY: window.innerHeight / 2,
  hasPointer: false,
};
const canUseCustomCursor = window.matchMedia(
  "(pointer: fine) and (prefers-reduced-motion: no-preference)",
).matches;

const updateGlobalPointerPosition = (event) => {
  pointerState.clientX = event.clientX;
  pointerState.clientY = event.clientY;
  pointerState.hasPointer = true;
};

window.addEventListener("pointermove", updateGlobalPointerPosition, { passive: true });
window.addEventListener("mousemove", updateGlobalPointerPosition, { passive: true });

if (cursorDot && canUseCustomCursor) {
  document.documentElement.classList.add("has-custom-cursor");

  gsap.set(cursorDot, { xPercent: -50, yPercent: -50 });

  const cursorX = gsap.quickTo(cursorDot, "x", { duration: 0.28, ease: "power3.out" });
  const cursorY = gsap.quickTo(cursorDot, "y", { duration: 0.28, ease: "power3.out" });
  const activateCursor = () => cursorDot.classList.add("is-active");
  const deactivateCursor = () => cursorDot.classList.remove("is-active", "is-hovering", "is-magnetic");

  window.addEventListener("pointermove", (event) => {
    updateGlobalPointerPosition(event);
    activateCursor();
    cursorX(pointerState.clientX);
    cursorY(pointerState.clientY);
  }, { passive: true });
  window.addEventListener("mouseleave", deactivateCursor);

  document.addEventListener("pointerover", (event) => {
    if (event.target.closest("a, button, .magnetic-target, [data-cursor='magnetic']")) {
      cursorDot.classList.add("is-hovering");
    }
  });
  document.addEventListener("pointerout", (event) => {
    const interactiveTarget = event.target.closest("a, button, .magnetic-target, [data-cursor='magnetic']");

    if (interactiveTarget && !interactiveTarget.contains(event.relatedTarget)) {
      cursorDot.classList.remove("is-hovering");
    }
  });
}

let magneticStates = [];

const releaseMagneticTarget = (state) => {
  if (!state.isActive) {
    return;
  }

  state.isActive = false;
  state.resetTween?.kill();
  state.resetTween = gsap.to(state.target, {
    "--magnetic-x": 0,
    "--magnetic-y": 0,
    "--magnetic-tilt-x": 0,
    "--magnetic-scale": 1,
    duration: 0.95,
    ease: "elastic.out(1, 0.42)",
    overwrite: true,
  });
};

const refreshMagneticTargets = () => {
  magneticStates.forEach(releaseMagneticTarget);
  magneticStates = canUseCustomCursor
    ? gsap.utils.toArray(".magnetic-target").map((target) => ({
        target,
        isActive: false,
        resetTween: null,
        x: gsap.quickTo(target, "--magnetic-x", { duration: 0.34, ease: "power3.out" }),
        y: gsap.quickTo(target, "--magnetic-y", { duration: 0.34, ease: "power3.out" }),
        tiltX: gsap.quickTo(target, "--magnetic-tilt-x", { duration: 0.34, ease: "power3.out" }),
        scale: gsap.quickTo(target, "--magnetic-scale", { duration: 0.34, ease: "power3.out" }),
      }))
    : [];
};

if (canUseCustomCursor) {
  const magneticThreshold = 60;

  refreshMagneticTargets();

  gsap.ticker.add(() => {
    if (!pointerState.hasPointer || document.body.classList.contains("is-loading")) {
      return;
    }

    let hasMagneticLock = false;

    magneticStates.forEach((state) => {
      if (!document.documentElement.contains(state.target)) {
        return;
      }

      const rect = state.target.getBoundingClientRect();
      const expandedLeft = rect.left - magneticThreshold;
      const expandedRight = rect.right + magneticThreshold;
      const expandedTop = rect.top - magneticThreshold;
      const expandedBottom = rect.bottom + magneticThreshold;
      const isInsideMagneticField =
        pointerState.clientX >= expandedLeft &&
        pointerState.clientX <= expandedRight &&
        pointerState.clientY >= expandedTop &&
        pointerState.clientY <= expandedBottom;

      if (!isInsideMagneticField) {
        releaseMagneticTarget(state);
        return;
      }

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const deltaX = pointerState.clientX - centerX;
      const deltaY = pointerState.clientY - centerY;
      const outsideX = Math.max(Math.abs(deltaX) - rect.width / 2, 0);
      const outsideY = Math.max(Math.abs(deltaY) - rect.height / 2, 0);
      const outsideDistance = Math.hypot(outsideX, outsideY);
      const proximity = 1 - gsap.utils.clamp(0, 1, outsideDistance / magneticThreshold);
      const easedProximity = 1 - Math.pow(1 - proximity, 3);
      const pullLimit = 28;
      const normalizedX = gsap.utils.clamp(-1, 1, deltaX / (rect.width / 2 + magneticThreshold));
      const normalizedY = gsap.utils.clamp(-1, 1, deltaY / (rect.height / 2 + magneticThreshold));

      state.resetTween?.kill();
      state.isActive = true;
      hasMagneticLock = true;
      state.x(normalizedX * pullLimit * easedProximity);
      state.y(normalizedY * pullLimit * easedProximity);
      state.tiltX(normalizedY * -7 * easedProximity);
      state.scale(1 + easedProximity * 0.018);
    });

    cursorDot?.classList.toggle("is-magnetic", hasMagneticLock);
  });

  window.addEventListener("mouseleave", () => {
    magneticStates.forEach(releaseMagneticTarget);
    cursorDot?.classList.remove("is-magnetic");
  });
}

const createSoundEngine = () => {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;

  if (!AudioContextConstructor) {
    return null;
  }

  let audioContext;
  let masterGain;
  let isMuted = false;
  let lastHoverSound = 0;
  let lastWhooshSound = 0;

  const ensureContext = async () => {
    if (!audioContext) {
      audioContext = new AudioContextConstructor();
      masterGain = audioContext.createGain();
      masterGain.gain.value = isMuted ? 0 : 0.26;
      masterGain.connect(audioContext.destination);
    }

    if (audioContext.state === "suspended") {
      await audioContext.resume().catch(() => {});
    }

    return audioContext.state === "running";
  };

  const setMuted = (muted) => {
    isMuted = muted;

    if (masterGain && audioContext) {
      const now = audioContext.currentTime;
      masterGain.gain.cancelScheduledValues(now);

      if (isMuted) {
        masterGain.gain.setValueAtTime(0, now);
      } else {
        masterGain.gain.setTargetAtTime(0.26, now, 0.018);
      }
    }
  };

  const playHoverTone = async () => {
    if (isMuted || !(await ensureContext())) {
      return;
    }

    const now = audioContext.currentTime;

    if (now - lastHoverSound < 0.045) {
      return;
    }

    lastHoverSound = now;

    const toneGain = audioContext.createGain();
    const bodyOscillator = audioContext.createOscillator();
    const glassOscillator = audioContext.createOscillator();
    const filter = audioContext.createBiquadFilter();
    const duration = 0.078;

    filter.type = "bandpass";
    filter.frequency.setValueAtTime(520, now);
    filter.Q.setValueAtTime(2.1, now);
    toneGain.gain.setValueAtTime(0.0001, now);
    toneGain.gain.exponentialRampToValueAtTime(0.042, now + 0.012);
    toneGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    bodyOscillator.type = "sine";
    bodyOscillator.frequency.setValueAtTime(164, now);
    bodyOscillator.frequency.exponentialRampToValueAtTime(128, now + duration);
    glassOscillator.type = "triangle";
    glassOscillator.frequency.setValueAtTime(732, now);
    glassOscillator.frequency.exponentialRampToValueAtTime(684, now + duration);

    bodyOscillator.connect(filter);
    glassOscillator.connect(filter);
    filter.connect(toneGain);
    toneGain.connect(masterGain);
    bodyOscillator.start(now);
    glassOscillator.start(now);
    bodyOscillator.stop(now + duration);
    glassOscillator.stop(now + duration);
  };

  const playSectionWhoosh = async () => {
    if (isMuted || !(await ensureContext())) {
      return;
    }

    const now = audioContext.currentTime;

    if (now - lastWhooshSound < 0.55) {
      return;
    }

    lastWhooshSound = now;

    const duration = 0.58;
    const sampleRate = audioContext.sampleRate;
    const buffer = audioContext.createBuffer(1, Math.floor(sampleRate * duration), sampleRate);
    const data = buffer.getChannelData(0);

    for (let index = 0; index < data.length; index += 1) {
      const envelope = Math.sin((index / data.length) * Math.PI);
      data[index] = (Math.random() * 2 - 1) * envelope;
    }

    const noise = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const hum = audioContext.createOscillator();
    const noiseGain = audioContext.createGain();
    const humGain = audioContext.createGain();

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(960, now + duration * 0.58);
    filter.Q.setValueAtTime(0.72, now);

    noise.buffer = buffer;
    noiseGain.gain.setValueAtTime(0.0001, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.052, now + 0.16);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    hum.type = "sine";
    hum.frequency.setValueAtTime(52, now);
    hum.frequency.exponentialRampToValueAtTime(78, now + duration);
    humGain.gain.setValueAtTime(0.0001, now);
    humGain.gain.exponentialRampToValueAtTime(0.032, now + 0.2);
    humGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    noise.connect(filter);
    filter.connect(noiseGain);
    hum.connect(humGain);
    noiseGain.connect(masterGain);
    humGain.connect(masterGain);
    noise.start(now);
    hum.start(now);
    noise.stop(now + duration);
    hum.stop(now + duration);
  };

  return {
    ensureContext,
    setMuted,
    playHoverTone,
    playSectionWhoosh,
    get muted() {
      return isMuted;
    },
  };
};

const audioToggle = document.querySelector("#audio-toggle");
const soundEngine = createSoundEngine();

if (audioToggle && soundEngine) {
  const audioToggleLabel = audioToggle.querySelector(".audio-toggle__label");

  const syncAudioToggle = () => {
    const isEnabled = !soundEngine.muted;
    audioToggle.classList.toggle("is-audio-enabled", isEnabled);
    audioToggle.setAttribute("aria-pressed", isEnabled.toString());
    audioToggle.setAttribute("aria-label", isEnabled ? "Mute interface sound" : "Enable interface sound");

    if (audioToggleLabel) {
      audioToggleLabel.textContent = isEnabled ? "Sound" : "Muted";
    }
  };

  const unlockAudio = () => {
    if (!soundEngine.muted) {
      soundEngine.ensureContext();
    }
  };

  window.addEventListener("pointerdown", unlockAudio, { once: true });
  window.addEventListener("keydown", unlockAudio, { once: true });

  audioToggle.addEventListener("click", async () => {
    soundEngine.setMuted(!soundEngine.muted);
    syncAudioToggle();

    if (!soundEngine.muted) {
      await soundEngine.ensureContext();
      soundEngine.playHoverTone();
    }
  });

  document.addEventListener("pointerover", (event) => {
    const interactiveTarget = event.target.closest("a, button, .magnetic-target, [data-cursor='magnetic']");

    if (interactiveTarget && !interactiveTarget.contains(event.relatedTarget)) {
      soundEngine.playHoverTone();
    }
  });

  syncAudioToggle();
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

const kineticSection = document.querySelector("#kinetic-text-section");

if (kineticSection) {
  const kineticChars = gsap.utils.toArray(".char:not(.char--space)", kineticSection);
  const baseKineticState = {
    wght: 560,
    wdth: 94,
    slnt: 0,
    track: -0.018,
    y: 0,
    scaleY: 1,
  };
  let kineticReturnTween;
  let kineticReturnDelay;

  const charControls = kineticChars.map((char) => ({
    wght: gsap.quickTo(char, "--char-wght", { duration: 0.18, ease: "power3.out" }),
    wdth: gsap.quickTo(char, "--char-wdth", { duration: 0.18, ease: "power3.out" }),
    slnt: gsap.quickTo(char, "--char-slnt", { duration: 0.18, ease: "power3.out" }),
    track: gsap.quickTo(char, "--char-track", { duration: 0.18, ease: "power3.out" }),
    y: gsap.quickTo(char, "--char-y", { duration: 0.18, ease: "power3.out" }),
    scaleY: gsap.quickTo(char, "--char-scale-y", { duration: 0.18, ease: "power3.out" }),
  }));

  const returnKineticChars = () => {
    kineticReturnTween?.kill();
    kineticReturnTween = gsap.to(kineticChars, {
      "--char-wght": baseKineticState.wght,
      "--char-wdth": baseKineticState.wdth,
      "--char-slnt": baseKineticState.slnt,
      "--char-track": baseKineticState.track,
      "--char-y": baseKineticState.y,
      "--char-scale-y": baseKineticState.scaleY,
      duration: 1.35,
      ease: "elastic.out(1, 0.42)",
      stagger: { each: 0.012, from: "center" },
    });
  };

  ScrollTrigger.create({
    trigger: kineticSection,
    start: "top bottom",
    end: "bottom top",
    onUpdate: (self) => {
      const velocity = self.getVelocity();
      const direction = velocity >= 0 ? 1 : -1;
      const speed = gsap.utils.clamp(0, 1, Math.abs(velocity) / 2600);

      kineticReturnDelay?.kill();
      kineticReturnTween?.kill();

      if (speed < 0.035) {
        kineticReturnDelay = gsap.delayedCall(0.14, returnKineticChars);
        return;
      }

      charControls.forEach((control, index) => {
        const phase = Math.sin(index * 0.74 + speed * 5.8);
        const alternate = index % 2 === 0 ? 1 : -1;
        control.wght(baseKineticState.wght + speed * 360 + phase * speed * 90);
        control.wdth(baseKineticState.wdth + speed * 42 + Math.abs(phase) * speed * 12);
        control.slnt(direction > 0 ? -speed * 10 : -speed * 4);
        control.track(baseKineticState.track + speed * 0.045);
        control.y(direction * alternate * speed * 0.34);
        control.scaleY(baseKineticState.scaleY + speed * 0.24 + Math.abs(phase) * speed * 0.08);
      });

      kineticReturnDelay = gsap.delayedCall(0.16, returnKineticChars);
    },
    onLeave: returnKineticChars,
    onLeaveBack: returnKineticChars,
  });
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


const horizontalSection = document.querySelector("#horizontal-scroll-section");

if (horizontalSection) {
  const horizontalWrapper = horizontalSection.querySelector(".horizontal-wrapper");
  const horizontalPanels = gsap.utils.toArray(".horizontal-panel", horizontalSection);
  let horizontalReturnDelay;

  gsap.set(horizontalPanels, {
    transformPerspective: 1400,
    transformOrigin: "center center",
    force3D: true,
    willChange: "transform, opacity",
  });

  const panelMomentumControls = horizontalPanels.map((panel) => ({
    skewX: gsap.quickTo(panel, "skewX", { duration: 0.22, ease: "power3.out" }),
    rotationY: gsap.quickTo(panel, "rotationY", { duration: 0.22, ease: "power3.out" }),
    z: gsap.quickTo(panel, "z", { duration: 0.22, ease: "power3.out" }),
  }));

  const settleHorizontalPanels = () => {
    horizontalReturnDelay?.kill();
    gsap.to(horizontalPanels, {
      skewX: 0,
      rotationY: 0,
      z: 0,
      duration: 0.95,
      ease: "elastic.out(1, 0.48)",
      overwrite: true,
    });
  };

  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: horizontalSection,
      start: "top top",
      end: () => `+=${Math.max(1, horizontalWrapper.scrollWidth - window.innerWidth)}`,
      pin: true,
      scrub: 1,
      anticipatePin: 1,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        const velocity = self.getVelocity();
        const skew = gsap.utils.clamp(-9, 9, velocity / -420);
        const rotation = gsap.utils.clamp(-7, 7, velocity / 560);
        const depth = gsap.utils.clamp(0, 90, Math.abs(velocity) / 34);

        horizontalReturnDelay?.kill();

        panelMomentumControls.forEach((control, index) => {
          const phase = index % 2 === 0 ? 1 : -1;
          control.skewX(skew * (1 + index * 0.025));
          control.rotationY(rotation * phase);
          control.z(depth * phase * 0.28);
        });

        horizontalReturnDelay = gsap.delayedCall(0.12, settleHorizontalPanels);
      },
      onLeave: settleHorizontalPanels,
      onLeaveBack: settleHorizontalPanels,
    },
  }).to(horizontalWrapper, {
    x: () => -(horizontalWrapper.scrollWidth - window.innerWidth),
  });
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


if (soundEngine) {
  gsap.utils
    .toArray(
      "#hero, #kinetic-text-section, #reveal-section, #bento-section, #horizontal-scroll-section, #metrics-section",
    )
    .forEach((section) => {
      ScrollTrigger.create({
        trigger: section,
        start: "top 55%",
        end: "bottom 45%",
        onEnter: () => {
          if (!document.body.classList.contains("is-loading")) {
            soundEngine.playSectionWhoosh();
          }
        },
        onEnterBack: () => {
          if (!document.body.classList.contains("is-loading")) {
            soundEngine.playSectionWhoosh();
          }
        },
      });
    });
}

const isInternalRouteLink = (link) => {
  if (!link || link.target === "_blank" || link.hasAttribute("download")) {
    return false;
  }

  const url = new URL(link.href, window.location.href);

  if (url.origin !== window.location.origin) {
    return false;
  }

  if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) {
    return false;
  }

  return url.href !== window.location.href;
};

const fetchRouteShell = async (url, signal) => {
  const response = await fetch(url.href, {
    headers: {
      "X-Requested-With": "spa-router",
      Accept: "text/html",
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Route fetch failed: ${response.status}`);
  }

  const nextDocument = new DOMParser().parseFromString(await response.text(), "text/html");
  const nextShell = nextDocument.querySelector(".site-shell");

  if (!nextShell) {
    throw new Error("Fetched route does not include a .site-shell content frame.");
  }

  return {
    title: nextDocument.title,
    shellHTML: nextShell.innerHTML,
  };
};

let activeRouteController;
let isRouteTransitioning = false;

const resetScrollSystemsForRoute = () => {
  ScrollTrigger.getAll().forEach((trigger) => trigger.kill(true));
  ScrollTrigger.clearScrollMemory();
  gsap.killTweensOf(siteShell.children);
  lenis.scrollTo(0, { immediate: true });
  window.scrollTo(0, 0);
};

const revealRouteTransition = () => {
  if (!routeTransition) {
    return Promise.resolve();
  }

  const routeLine = routeTransition.querySelector(".route-transition__line");

  return gsap
    .timeline({ defaults: { ease: "power3.inOut" } })
    .set(routeTransition, { opacity: 1, clipPath: "inset(0 0 100% 0)", pointerEvents: "auto" })
    .set(routeLine, { scaleX: 0 })
    .to(routeTransition, { clipPath: "inset(0 0 0% 0)", duration: 0.72 })
    .to(routeLine, { scaleX: 1, duration: 0.48 }, "<0.1")
    .then();
};

const hideRouteTransition = () => {
  if (!routeTransition) {
    return Promise.resolve();
  }

  const routeLine = routeTransition.querySelector(".route-transition__line");

  return gsap
    .timeline({ defaults: { ease: "power3.out" } })
    .to(siteShell, { autoAlpha: 1, y: 0, scale: 1, duration: 0.85 }, 0)
    .to(routeLine, { scaleX: 0, duration: 0.42 }, 0)
    .to(routeTransition, { clipPath: "inset(100% 0 0 0)", opacity: 0, duration: 0.82 }, 0.06)
    .set(routeTransition, { clipPath: "inset(0 0 100% 0)", pointerEvents: "none" })
    .then();
};

const navigateToRoute = async (url, { replace = false } = {}) => {
  if (!siteShell || isRouteTransitioning) {
    return;
  }

  isRouteTransitioning = true;
  activeRouteController?.abort();
  activeRouteController = new AbortController();

  try {
    lenis.stop();
    await revealRouteTransition();

    const nextRoute = await fetchRouteShell(url, activeRouteController.signal);
    resetScrollSystemsForRoute();
    siteShell.innerHTML = nextRoute.shellHTML;
    document.title = nextRoute.title || document.title;

    if (replace) {
      window.history.replaceState({ path: url.href }, "", url.href);
    } else {
      window.history.pushState({ path: url.href }, "", url.href);
    }

    refreshMagneticTargets();
    gsap.set(siteShell, { autoAlpha: 0, y: 56, scale: 0.992, willChange: "transform, opacity" });

    await new Promise((resolve) => requestAnimationFrame(resolve));
    ScrollTrigger.refresh(true);
    await hideRouteTransition();
    lenis.start();
    ScrollTrigger.refresh(true);
  } catch (error) {
    console.warn(error);
    await hideRouteTransition();
    lenis.start();
  } finally {
    isRouteTransitioning = false;
  }
};

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");

  if (
    !link ||
    event.defaultPrevented ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    !isInternalRouteLink(link)
  ) {
    return;
  }

  event.preventDefault();
  navigateToRoute(new URL(link.href, window.location.href));
});

window.addEventListener("popstate", () => {
  navigateToRoute(new URL(window.location.href), { replace: true });
});

window.addEventListener("load", () => {
  ScrollTrigger.refresh();
});
