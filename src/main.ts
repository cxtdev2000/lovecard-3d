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
  measureDrawPaths();

  const music = initMusic();
  const petals = initPetals();
  initEnvelope(() => {
    music.start();
    petals.start();
  });
  initCountdown();
  initFoldCard();
  initReveal();
  initPauseOffscreen();

  // The envelope covers the card until the guest taps it, so the rest can wait until the first
  // paint is done instead of competing with it.
  const idle = window.requestIdleCallback ?? ((fn: () => void) => window.setTimeout(fn, 200));
  idle(
    () => {
      initFlipCards();
      initGallery();
      initGift();
      initRsvp();
      initWishes();
      initCalendar();
      initLoveThread();
      initTilt();
      initThemePicker();
      initAutoScroll();
      initCursorTrail();
    },
    { timeout: 1500 },
  );
}

boot();
