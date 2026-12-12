/**
 * CSS shared by /view and /stream (grids, logos, BaseView's points animation, sponsors). Rendered in a <style> inside
 * each page, not imported globally: the rules (e.g. `#sponsors div`, `.main`) would also hit the controller.
 */
export const DISPLAY_CSS = `#home,
#time-container,
#away,
.TOL-container,
.fouls-container,
#timeout-clock-and-posession-container {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-template-rows: repeat(12, 1fr);
}

.main {
  overflow: hidden;
}

.order-1 {
  order: -1;
}

.points-logo {
  position: relative;
  max-width: 80%;
  max-height: 80%;
  aspect-ratio: 1/1;
}

.points-logo img {
  position: relative;
  max-width: 100%;
  max-height: 100%;
  z-index: 2;
}

.points-logo img.image-shadow {
  position: absolute;
  top: 0;
  left: 0;
  filter: blur(9px) contrast(0%) brightness(10%);
  transform: translate(3%, 3%);
  z-index: 1;
}

.animation {
  display: none;
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  color: white;
}

.with-animate {
  position: relative;
  overflow: visible;
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  grid-template-rows: 1fr;
}

@keyframes setWithAnimate_Number {
  0% {
    transform: scale(0);
  }

  40% {
    transform: scale(2);
  }

  60% {
    transform: scale(2);
  }

  100% {
    transform: scale(0);
  }
}

@keyframes setWithAnimate_Container {
  0% {
    backdrop-filter: blur(0px);
  }

  40% {
    backdrop-filter: blur(50px);
  }

  60% {
    backdrop-filter: blur(50px);
  }

  100% {
    backdrop-filter: blur(0px);
  }
}

.setWithAnimate_Number {
  animation: setWithAnimate_Number 2000ms ease 0s 1 normal forwards;
}

.setWithAnimate_Container {
  display: grid;
  grid-template-columns: 1fr;
  grid-template-rows: 1fr;
  mask: radial-gradient(circle, black 50%, transparent 100%);
  animation: setWithAnimate_Container 2000ms ease 0s 1 normal forwards;
}

#sponsors {
  position: relative;
}

#sponsors div,
#sponsor-of-the-day {
  width: 100%;
  height: 98%;
  background-repeat: no-repeat;
  background-position: center;
  background-size: contain;
  position: absolute;
  top: 2%;
  left: 0;
  opacity: 0;
}

.hide {
  display: none !important;
}
`;
