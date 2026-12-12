import { MetaProvider, Title } from '@solidjs/meta';
import { BaseView } from '../components/BaseView';
import { TeamLogo } from '../components/TeamLogo';
import * as m from '../main';
import * as g from '../gametime';
import { fileSrc, uploadVersions } from '../uploadVersions';
import { DISPLAY_CSS } from '../components/displayStyle';

const STREAM_CSS = `
.fouls-container {
  column-gap: 0.5vw;
}

.fouls-container div {
  border-radius: 0.5vw;
}
`;

/** The 5 foul dots of a team: yellow up to its number of fouls, all red in the bonus (>= 5). */
function FoulDots(props) {
  return [1, 2, 3, 4, 5].map((n) => (
    <div
      class="rs-12 cs-2"
      style={{ 'background-color': props.fouls >= 5 ? 'red' : props.fouls >= n ? 'yellow' : 'white' }}
    ></div>
  ));
}

export function Stream() {
  return (
    <BaseView>
      {({ state, getPosessionArrowStyle }) => (
        <MetaProvider>
          <Title>Scoreboard - Stream</Title>
          <div
            class="main"
            style={m.getMainStyle(
              () => state.display.background,
              () => state.display.textColor,
              { height: '10vw' },
              uploadVersions(),
            )}
          >
            <Show when={state.time.period > 0}>
              <div id="away" class="rs-12 cs-4">
                <div class="center points-logo rs-11 cs-6">
                  <TeamLogo logo={state.away.logo} alt="GAST" />
                </div>

                <div
                  class="points-container with-animate center stretch rs-11 cs-6"
                  style="position: relative; overflow: hidden"
                >
                  <span class="display center r-1 cs-3 fs-8">{state.away.points}</span>
                  <div class="animation fs-3">
                    <span class="center rs-1 cs-1"></span>
                  </div>
                </div>
                <div class="fouls-container rs-1 cs-12">
                  <FoulDots fouls={state.away.fouls} />
                </div>
              </div>

              <div id="home" class="rs-12 cs-4">
                <div
                  class="points-container with-animate center stretch rs-11 cs-6"
                  style="position: relative; overflow: hidden"
                >
                  <span class="display center r-1 cs-3 fs-8">{state.home.points}</span>
                  <div class="animation fs-3">
                    <span class="center rs-1 cs-1"></span>
                  </div>
                </div>
                <div class="center points-logo rs-11 cs-6">
                  <TeamLogo logo={state.home.logo} alt="HEIM" />
                </div>
                <div class="fouls-container rs-1 cs-12">
                  <div class="rs-12 cs-2"></div>
                  <FoulDots fouls={state.home.fouls} />
                </div>
              </div>

              <div id="time-container" class="rs-12 cs-4">
                <span class="center digital-clock-font cs-12 rs-8 fs-7">
                  {m.getTimeToDisplay(state.time.gameClock, {
                    displayMinutes: true,
                    displayTenthSeconds: !state.time.isCurrentlyPause,
                    displayNull: true,
                  })}
                </span>
                {/* <span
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
                </span> */}
                <Show when={!state.sponsors.sponsorsPlaying}>
                  <span class="center fs-4 rs-4 cs-12">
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
            </Show>

            <Show when={state.time.period === 0}>
              <div id="away" class="rs-12 cs-3">
                <div class="center points-logo cs-12 rs-12" style="max-width: 100%; max-height: 100%">
                  <TeamLogo logo={state.away.logo} alt="GAST" />
                </div>
              </div>
              <div id="time-container" class="rs-12 cs-6">
                <span class="center digital-clock-font cs-12 rs-12 fs-8">
                  {m.getTimeToDisplay(state.time.gameClock, {
                    displayMinutes: true,
                    displayTenthSeconds: false,
                    displayNull: true,
                  })}
                </span>
              </div>
              <div id="home" class="rs-12 cs-3">
                <div class="center points-logo cs-12 rs-12" style="max-width: 100%; max-height: 100%">
                  <TeamLogo logo={state.home.logo} alt="HEIM" />
                </div>
              </div>
            </Show>
          </div>

          <style>{DISPLAY_CSS + STREAM_CSS}</style>
        </MetaProvider>
      )}
    </BaseView>
  );
}
