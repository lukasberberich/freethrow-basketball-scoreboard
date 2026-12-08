import { createStore } from 'solid-js/store';
import * as m from '../main';
import * as g from '../gametime';
import ReconnectingWebSocket from 'reconnecting-websocket';
import { updateUploadVersions } from '../uploadVersions';

export function BaseView(props) {
  let [state, setState] = createStore({
    home: { points: 0, fouls: 0, tol: 2, logo: null },
    away: { points: 0, fouls: 0, tol: 2, logo: null },
    time: { gameClock: m.minutes(15), timeoutClock: 0, isCurrentlyPause: true, period: 0 },
    posessionArrow: null,
    display: { mirrored: false, controllerSwapped: false, background: null, textColor: null },
    sponsors: { list: [], sponsorOfTheDay: null, sponsorsPlaying: false },
    gameSettings: g.DEFAULT_SETTINGS,
  });

  let gameClockIntervall = null;
  let timeoutClockIntervall = null;

  const webSocketServerUrl = `ws://${window.location.hostname}:8080`;
  const websocket = new ReconnectingWebSocket(webSocketServerUrl);

  websocket.onopen = () => init();

  function init() {
    // first the file versions, so logos, background and sponsors load with their versioned URL right away
    m.readValue(websocket, m.READ_ACTIONS.UPLOAD.VERSIONS);
    m.readValue(websocket, m.READ_ACTIONS.HOME.POINTS);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.POINTS);
    m.readValue(websocket, m.READ_ACTIONS.HOME.FOULS);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.FOULS);
    m.readValue(websocket, m.READ_ACTIONS.HOME.TOL);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.TOL);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.HOME_LOGO);
    m.readValue(websocket, m.READ_ACTIONS.AWAY.LOGO);
    m.readValue(websocket, m.READ_ACTIONS.SETTINGS.GAMETIME);
    m.readValue(websocket, m.READ_ACTIONS.TIME.PERIOD);
    m.readValue(websocket, m.READ_ACTIONS.TIME.GAMECLOCK);
    m.readValue(websocket, m.READ_ACTIONS.TIME.IS_PAUSE);
    m.readValue(websocket, m.READ_ACTIONS.POSESSION_ARROW);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.DISPLAY_MIRRORED);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.CONTROLLER_SWAPPED);
    m.readValue(websocket, m.READ_ACTIONS.DISPLAY.BACKGROUND);
    m.readValue(websocket, m.READ_ACTIONS.CONFIG.DISPLAY_TEXT_COLOR);
    m.readValue(websocket, m.READ_ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY);
    m.readValue(websocket, m.READ_ACTIONS.UPLOAD.AVAILABLE_SPONSORS);
  }

  websocket.onmessage = (event) => {
    var { action, value, time, filename } = JSON.parse(event.data);

    switch (action) {
      case m.ACTIONS.UPLOAD.VERSIONS:
        updateUploadVersions(value);
        break;
      case m.ACTIONS.HOME.POINTS:
        setFieldAnimate(
          state.home.points,
          (v) => setState('home', 'points', v),
          '#home .points-container',
          Number(value),
          state.time.period > 0,
        );
        break;
      case m.ACTIONS.AWAY.POINTS:
        setFieldAnimate(
          state.away.points,
          (v) => setState('away', 'points', v),
          '#away .points-container',
          Number(value),
          state.time.period > 0,
        );
        break;
      case m.ACTIONS.TIME.GAMECLOCK.SET:
      case m.ACTIONS.TIME.GAMECLOCK.PAUSE:
        startStopSetTime(value, action);
        break;
      case m.ACTIONS.TIME.GAMECLOCK.START:
        var newTimer = m.getNewTimerToStart(value, time);
        startStopSetTime(newTimer, action);
        break;
      case m.GAMETIME_DB_KEY:
        startStopSetTime(value, m.ACTIONS.TIME.GAMECLOCK.SET);
        break;
      case m.ACTIONS.TIME.IS_PAUSE:
        setState('time', 'isCurrentlyPause', value);
        break;
      case m.ACTIONS.TIME.TIMEOUT.SET:
      case m.ACTIONS.TIME.TIMEOUT.PAUSE:
      case m.ACTIONS.TIME.TIMEOUT.START:
        startStopSetTime(value, action);
        break;
      case m.ACTIONS.TIME.PERIOD:
        setState('time', 'period', Number(value));
        break;
      case m.ACTIONS.SETTINGS.GAMETIME:
        setState('gameSettings', g.parseSettings(value));
        break;
      case m.ACTIONS.CONFIG.HOME_LOGO:
        // null = no logo: TeamLogo shows the basketball SVG
        setState('home', 'logo', m.normalizeLogo(value));
        break;
      case m.ACTIONS.AWAY.LOGO:
        setState('away', 'logo', m.normalizeLogo(value));
        break;
      case m.ACTIONS.HOME.FOULS:
        setState('home', 'fouls', Number(value));
        break;
      case m.ACTIONS.AWAY.FOULS:
        setState('away', 'fouls', Number(value));
        break;
      case m.ACTIONS.HOME.TOL:
        setState('home', 'tol', Number(value));
        break;
      case m.ACTIONS.AWAY.TOL:
        setState('away', 'tol', Number(value));
        break;
      case m.ACTIONS.POSESSION_ARROW:
        setState('posessionArrow', value);
        break;
      case m.ACTIONS.CONFIG.DISPLAY_MIRRORED:
        setState('display', 'mirrored', value === true);
        break;
      case m.ACTIONS.CONFIG.CONTROLLER_SWAPPED:
        setState('display', 'controllerSwapped', value === true);
        break;
      case m.ACTIONS.DISPLAY.BACKGROUND:
        setState('display', 'background', value || '');
        break;
      case m.ACTIONS.CONFIG.DISPLAY_TEXT_COLOR:
        setState('display', 'textColor', value);
        break;
      case m.ACTIONS.DISPLAY.SPONSOR_OF_THE_DAY:
        setState('sponsors', 'sponsorOfTheDay', value);
        break;
      case m.ACTIONS.UPLOAD.SPONSOR.PLAY:
        setState('sponsors', 'sponsorsPlaying', true);
        break;
      case m.ACTIONS.UPLOAD.SPONSOR.STOP:
        setState('sponsors', 'sponsorsPlaying', false);
        break;
      case m.ACTIONS.UPLOAD.SPONSOR.ADD:
        // a replaced sponsor is not listed twice; its new version (UPLOAD.VERSIONS) reloads the image
        var newSponsors = shuffleArray([...state.sponsors.list.filter((s) => s !== filename), filename]);
        // For rerendering all components in For-Loop
        setState('sponsors', 'list', []);
        setState('sponsors', 'list', newSponsors);
        break;
      case m.ACTIONS.UPLOAD.SPONSOR.DELETE:
        var newSponsors = state.sponsors.list.filter((s) => s !== filename);
        if (state.sponsors.sponsorOfTheDay === filename) {
          setState('sponsors', 'sponsorOfTheDay', null);
        }
        // For rerendering all components in For-Loop
        setState('sponsors', 'list', []);
        setState('sponsors', 'list', newSponsors);
        break;
      case m.READ_ACTIONS.UPLOAD.AVAILABLE_SPONSORS:
        setState('sponsors', 'list', shuffleArray(value));
        break;
    }
  };

  /**
   *
   * @param {number} previousValue
   * @param {Function<number>} setValue
   * @param {string} containerQuery
   * @param {number} newValue
   */
  function setFieldAnimate(previousValue, setValue, containerQuery, newValue, isDisplayed) {
    var diff = newValue - Number(previousValue);
    if (diff < 1 || !isDisplayed) {
      setValue(newValue);
    } else {
      var div = document.querySelector(`${containerQuery} .animation`);
      div.firstChild.innerHTML = addNumberDisplay(diff);
      div.classList.add('setWithAnimate_Container');
      div.firstChild.classList.add('setWithAnimate_Number');
      setTimeout(() => setValue(newValue), 1000);
      setTimeout(() => {
        div.firstChild.innerHTML = '';
        div.classList.remove('setWithAnimate_Container');
        div.firstChild.classList.remove('setWithAnimate_Number');
      }, 2000);
    }
  }

  function addNumberDisplay(number) {
    return number < 1 ? '' + number : '+' + number;
  }

  /** Team shown on the left / right of the display (follows the controller, see m.getLeftTeam). */
  function leftTeam() {
    return m.getLeftTeam(state.display.controllerSwapped, state.display.mirrored);
  }

  function rightTeam() {
    return m.otherTeam(leftTeam());
  }

  /**
   * POSESSION_ARROW is a direction from the controller's view ('left' | 'right'), not a team, so swapping the teams in
   * the controller does not change it. On a mirrored display the arrows are turned.
   */
  function getPosessionArrowStyle(direction) {
    if (!state.posessionArrow) {
      return {};
    }
    var active = state.display.mirrored ? direction !== state.posessionArrow : direction === state.posessionArrow;
    return active ? { color: 'rgb(175, 0, 0)' } : {};
  }

  function shuffleArray(array) {
    return array
      .map((value) => ({ value, sort: Math.random() }))
      .sort((a, b) => a.sort - b.sort)
      .map(({ value }) => value);
  }

  /**
   *
   * @param {number} timer
   * @param {string} action
   */
  function startStopSetTime(timer, action) {
    switch (action) {
      case m.ACTIONS.TIME.GAMECLOCK.SET:
      case m.ACTIONS.TIME.GAMECLOCK.PAUSE:
        gameClockIntervall = clearInterval(gameClockIntervall);
        setState('time', 'gameClock', timer);
        break;
      case m.ACTIONS.TIME.GAMECLOCK.START:
        setState('time', 'gameClock', timer);
        gameClockIntervall = clearInterval(gameClockIntervall);
        gameClockIntervall = setInterval(
          () => displayTimer(state.time.gameClock, (value) => setState('time', 'gameClock', value), gameClockIntervall),
          100,
        );
        break;
      case m.ACTIONS.TIME.TIMEOUT.SET:
      case m.ACTIONS.TIME.TIMEOUT.PAUSE:
        timeoutClockIntervall = clearInterval(timeoutClockIntervall);
        setState('time', 'timeoutClock', timer);
        break;
      case m.ACTIONS.TIME.TIMEOUT.START:
        setState('time', 'timeoutClock', timer);
        timeoutClockIntervall = clearInterval(timeoutClockIntervall);
        timeoutClockIntervall = setInterval(
          () =>
            displayTimer(
              state.time.timeoutClock,
              (value) => setState('time', 'timeoutClock', value),
              timeoutClockIntervall,
            ),
          100,
        );
        break;
      default:
        break;
    }
  }

  function displayTimer(timer, setTime, clockIntervall) {
    if (timer <= 0) {
      setTime(0);
      clockIntervall = clearInterval(clockIntervall);
      return;
    }

    timer--;

    setTime(timer);
  }

  return props.children({ state, setState, getPosessionArrowStyle, leftTeam, rightTeam });
}
