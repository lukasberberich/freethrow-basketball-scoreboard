import { MetaProvider, Title } from '@solidjs/meta';
import { BaseView } from '../components/BaseView';
import { TeamLogo } from '../components/TeamLogo';
import * as m from '../main';
import * as g from '../gametime';
import { SponsorImage } from '../components/SponsorImage';
import { fileSrc, uploadVersions } from '../uploadVersions';

export function View() {
  return (
    <BaseView>
      {({ state, setState, getPosessionArrowStyle, leftTeam, rightTeam }) => {
        // Which team is shown in the left / right block: like the controller (also when it is swapped), the other way
        // round when the display is mirrored (BaseView.leftTeam / m.getLeftTeam).
        // The ids follow the team, so BaseView's points animation ('#home .points-container') hits the right block.
        const left = leftTeam;
        const right = rightTeam;
        const teamLabel = (team) => (team === 'home' ? 'HEIM' : 'GAST');
        return (
          <MetaProvider>
            <Title>Scoreboard - View</Title>
            <div
              class="main"
              style={m.getMainStyle(
                () => state.display.background,
                () => state.display.textColor,
                {},
                uploadVersions(),
              )}
            >
              <Show when={state.time.period > 0}>
                <div id={left()} class={state.sponsors.sponsorsPlaying ? 'rs-4 cs-4' : 'rs-12 cs-4'}>
                  <div class={'center points-logo cs-6 ' + (state.sponsors.sponsorsPlaying ? 'rs-9' : 'rs-4')}>
                    <TeamLogo logo={state[left()].logo} alt={teamLabel(left())} />
                  </div>

                  <div
                    class={
                      'points-container with-animate center stretch ' +
                      (state.sponsors.sponsorsPlaying ? 'rs-9 cs-6' : 'rs-5 cs-12')
                    }
                    style="position: relative; overflow: hidden"
                  >
                    <span class={'display center r-1 cs-3 ' + (state.sponsors.sponsorsPlaying ? 'fs-12' : 'fs-20')}>
                      {state[left()].points}
                    </span>
                    <div class="animation fs-10">
                      <span class="center rs-1 cs-1"></span>
                    </div>
                  </div>
                  <div class="TOL-container rs-3 cs-6">
                    <span
                      class={
                        'display center ' + (state.sponsors.sponsorsPlaying ? 'rs-12 cs-6 fs-7' : 'rs-8 cs-12 fs-10')
                      }
                    >
                      {state[left()].tol}
                    </span>
                    <span
                      class={
                        'description center ' +
                        (state.sponsors.sponsorsPlaying ? 'rs-12 cs-6 fs-3 order-1' : 'rs-4 cs-12 fs-5')
                      }
                    >
                      T.O.L.
                    </span>
                  </div>
                  <div
                    class="fouls-container rs-3 cs-6"
                    style={{ 'background-color': state[left()].fouls > 4 ? 'red' : 'unset' }}
                  >
                    <span
                      class={
                        'display center ' + (state.sponsors.sponsorsPlaying ? 'rs-12 cs-6 fs-7' : 'rs-8 cs-12 fs-10')
                      }
                    >
                      {state[left()].fouls}
                    </span>
                    <span
                      class={
                        'description center ' +
                        (state.sponsors.sponsorsPlaying ? 'rs-12 cs-6 fs-3 order-1' : 'rs-4 cs-12 fs-5')
                      }
                    >
                      FOULS
                    </span>
                  </div>
                </div>

                <div id="time-container" class={state.sponsors.sponsorsPlaying ? 'rs-4 cs-4' : 'rs-12 cs-4'}>
                  <span
                    class={
                      'center digital-clock-font cs-12 ' + (state.sponsors.sponsorsPlaying ? 'rs-9 fs-9' : 'rs-4 fs-18')
                    }
                  >
                    {m.getTimeToDisplay(state.time.gameClock, {
                      displayMinutes: true,
                      displayTenthSeconds: !state.time.isCurrentlyPause,
                      displayNull: true,
                    })}
                  </span>
                  <span
                    class={'stretch cs-12 ' + (state.sponsors.sponsorsPlaying ? 'rs-3' : 'rs-2')}
                    id="timeout-clock-and-posession-container"
                  >
                    <Show when={!state.sponsors.sponsorsPlaying}>
                      <span
                        class="posession-arrow rs-12 cs-3 justify-start align-center fs-10"
                        style={getPosessionArrowStyle('left')}
                      >
                        &#x25C0;
                      </span>
                    </Show>
                    <span
                      class={
                        'digital-clock-font center rs-12 ' +
                        (state.sponsors.sponsorsPlaying ? 'cs-12 fs-5' : 'cs-6 fs-10')
                      }
                    >
                      {m.getTimeToDisplay(state.time.timeoutClock, {
                        displayMinutes: false,
                        displayTenthSeconds: false,
                        displayNull: false,
                      })}
                    </span>
                    <Show when={!state.sponsors.sponsorsPlaying}>
                      <span
                        class="posession-arrow rs-12 cs-3 justify-end align-center fs-10"
                        style={getPosessionArrowStyle('right')}
                      >
                        &#x25B6;
                      </span>
                    </Show>
                  </span>
                  <Show when={!state.sponsors.sponsorsPlaying}>
                    <span class="center fs-10 rs-4 cs-12">
                      {g.getPeriodDisplay(state.gameSettings, state.time.period)}
                    </span>
                  </Show>
                  <Show when={!state.sponsors.sponsorsPlaying}>
                    <div class="rs-2 cs-12" style="position: relative">
                      <Show when={state.sponsors.sponsorOfTheDay}>
                        <div
                          style={`opacity: 1; background-image: url('${fileSrc('sponsors', state.sponsors.sponsorOfTheDay)}')`}
                          id="sponsor-of-the-day"
                        ></div>
                      </Show>
                    </div>
                  </Show>
                </div>

                <div id={right()} class={state.sponsors.sponsorsPlaying ? 'rs-4 cs-4' : 'rs-12 cs-4'}>
                  <div
                    class={'center points-logo cs-6 ' + (state.sponsors.sponsorsPlaying ? 'rs-9' : 'rs-4')}
                    style={state.sponsors.sponsorsPlaying ? '' : 'grid-column: 6/13'}
                  >
                    <TeamLogo logo={state[right()].logo} alt={teamLabel(right())} />
                  </div>
                  <div
                    class={
                      'points-container with-animate center stretch ' +
                      (state.sponsors.sponsorsPlaying ? 'rs-9 cs-6 order-1' : 'rs-5 cs-12')
                    }
                  >
                    <span class={'display center r-1 cs-3 ' + (state.sponsors.sponsorsPlaying ? 'fs-12' : 'fs-20')}>
                      {state[right()].points}
                    </span>
                    <div class="animation fs-10">
                      <span class="center rs-1 cs-1"></span>
                    </div>
                  </div>
                  <div
                    class="fouls-container rs-3 cs-6"
                    style={{ 'background-color': state[right()].fouls > 4 ? 'red' : 'unset' }}
                  >
                    <span
                      class={
                        'display center ' + (state.sponsors.sponsorsPlaying ? 'rs-12 cs-6 fs-7' : 'rs-8 cs-12 fs-10')
                      }
                    >
                      {state[right()].fouls}
                    </span>
                    <span
                      class={
                        'description center ' +
                        (state.sponsors.sponsorsPlaying ? 'rs-12 cs-6 fs-3 order-1' : 'rs-4 cs-12 fs-5')
                      }
                    >
                      FOULS
                    </span>
                  </div>
                  <div class="TOL-container rs-3 cs-6">
                    <span
                      class={
                        'display center ' + (state.sponsors.sponsorsPlaying ? 'rs-12 cs-6 fs-7' : 'rs-8 cs-12 fs-10')
                      }
                    >
                      {state[right()].tol}
                    </span>
                    <span
                      class={
                        'description center ' +
                        (state.sponsors.sponsorsPlaying ? 'rs-12 cs-6 fs-3 order-1' : 'rs-4 cs-12 fs-5')
                      }
                    >
                      T.O.L.
                    </span>
                  </div>
                </div>

                <div id="sponsors" class="rs-8 cs-12">
                  <Show when={state.sponsors.sponsorsPlaying}>
                    <For each={state.sponsors.list}>
                      {(f, index) => <SponsorImage file={f} index={index()} numOfFiles={state.sponsors.list.length} />}
                    </For>
                  </Show>
                </div>
              </Show>

              <Show when={state.time.period === 0}>
                <div
                  id={left()}
                  class={
                    !state.sponsors.sponsorOfTheDay && state.sponsors.list.length === 0 ? 'rs-12 cs-3' : 'rs-4 cs-3'
                  }
                >
                  <div class="center points-logo cs-12 rs-12" style="max-width: 100%; max-height: 100%">
                    <TeamLogo logo={state[left()].logo} alt={teamLabel(left())} />
                  </div>
                </div>
                <div
                  id="time-container"
                  class={
                    !state.sponsors.sponsorOfTheDay && state.sponsors.list.length === 0 ? 'rs-12 cs-6' : 'rs-4 cs-6'
                  }
                >
                  <span class="center digital-clock-font cs-12 rs-12 fs-12">
                    {m.getTimeToDisplay(state.time.gameClock, {
                      displayMinutes: true,
                      displayTenthSeconds: false,
                      displayNull: true,
                    })}
                  </span>
                </div>
                <div
                  id={right()}
                  class={
                    !state.sponsors.sponsorOfTheDay && state.sponsors.list.length === 0 ? 'rs-12 cs-3' : 'rs-4 cs-3'
                  }
                >
                  <div class="center points-logo cs-12 rs-12" style="max-width: 100%; max-height: 100%">
                    <TeamLogo logo={state[right()].logo} alt={teamLabel(right())} />
                  </div>
                </div>
                <Show when={state.sponsors.sponsorOfTheDay}>
                  <span class="center rs-2 cs-12 fs-5 font-bold">SPONSOR OF THE DAY</span>
                  <div class="rs-6 cs-12" style="position: relative">
                    <div
                      style={`opacity: 1; background-image: url('${fileSrc('sponsors', state.sponsors.sponsorOfTheDay)}')`}
                      id="sponsor-of-the-day"
                    ></div>
                  </div>
                </Show>
                <Show when={!state.sponsors.sponsorOfTheDay && state.sponsors.list.length > 0}>
                  <div id="sponsors" class="rs-9 cs-12">
                    <For each={state.sponsors.list}>
                      {(f, index) => <SponsorImage file={f} index={index()} numOfFiles={state.sponsors.list.length} />}
                    </For>
                  </div>
                </Show>
              </Show>
            </div>

            <style>{`#home,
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
            `}</style>
          </MetaProvider>
        );
      }}
    </BaseView>
  );
}
