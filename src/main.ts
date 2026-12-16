import "./styles/main.css";
import { initAutoScroll } from "./features/auto-scroll";
import { initCalendar } from "./features/calendar";
import { initCountdown } from "./features/countdown";
import { initCursorTrail } from "./features/cursor-trail";
import { initEnvelope } from "./features/envelope";
import { initFlipCards } from "./features/flip-cards";
import { initFoldCard } from "./features/fold-card";
import { initGallery } from "./features/gallery";
import { initGift } from "./features/gift";
import { initLoveThread } from "./features/love-thread";
import { initMusic } from "./features/music";
import { initPetals } from "./features/petals";
import { initRsvp } from "./features/rsvp";
import { initWishes } from "./features/wishes";
import { bootTheme, initThemePicker } from "./features/theme";
import { $ } from "./lib/dom";
import { measureDrawPaths } from "./lib/ornaments";
import { initPauseOffscreen } from "./lib/pause-offscreen";
import { applyTierClass } from "./lib/perf";
import { initReveal } from "./lib/reveal";
import { applySettings } from "./lib/settings";
import { initTilt } from "./lib/tilt";
import { render } from "./render";

// Settings saved on /manage replace parts of the built-in config, so they load before the first render.
async function boot() {
  await applySettings();
  applyTierClass();
  bootTheme();
  render($("#app"));
  measureDrawPaths($("#intro"));

  const music = initMusic();
  const petals = initPetals();
  initEnvelope(() => {
    music.start();
    petals.start();
    // The card stays unrendered (content-visibility) behind the envelope, so the work that lays it
    // out runs here, while the flap opens on the compositor, in small tasks that never block input.
    const steps = [
      () => {
        measureDrawPaths();
        initFoldCard();
      },
      initFlipCards,
      initGallery,
      initLoveThread,
      initTilt,
      initAutoScroll,
      initCursorTrail,
    ];
    const run = () => {
      steps.shift()?.();
      if (steps.length) setTimeout(run, 0);
    };
    run();
  });
  initCountdown();
  initReveal();
  initPauseOffscreen();

  // Nothing here needs the card laid out, and it can wait until the first paint is done.
  const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 200));
  idle(
    () => {
      initGift();
      initRsvp();
      initWishes();
      initCalendar();
      initThemePicker();
    },
    { timeout: 1500 },
  );
}

boot();
