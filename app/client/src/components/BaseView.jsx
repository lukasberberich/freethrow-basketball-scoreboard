import { createStore } from 'solid-js/store';
import * as m from '../main';
import * as g from '../gametime';
import ReconnectingWebSocket from 'reconnecting-websocket';
import { updateUploadVersions } from '../uploadVersions';
import { createPointsAnimator } from '../pointsAnimation';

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

  // local countdowns: field in state.time -> its interval while running
  const clockIntervals = { gameClock: null, timeoutClock: null };

  // numeric team fields: action -> [team, field]
  const TEAM_NUMBERS = {
    [m.ACTIONS.HOME.FOULS]: ['home', 'fouls'],
    [m.ACTIONS.AWAY.FOULS]: ['away', 'fouls'],
    [m.ACTIONS.HOME.TOL]: ['home', 'tol'],
    [m.ACTIONS.AWAY.TOL]: ['away', 'tol'],
  };

  const websocket = new ReconnectingWebSocket(m.getWebSocketUrl());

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

    if (TEAM_NUMBERS[action]) {
      setState(...TEAM_NUMBERS[action], Number(value));
      return;
    }

    switch (action) {
      case m.ACTIONS.UPLOAD.VERSIONS:
        updateUploadVersions(value);
        break;
      case m.ACTIONS.HOME.POINTS:
        setPointsAnimated('home', Number(value));
        break;
      case m.ACTIONS.AWAY.POINTS:
        setPointsAnimated('away', Number(value));
        break;
      case m.ACTIONS.TIME.GAMECLOCK.SET:
      case m.ACTIONS.TIME.GAMECLOCK.PAUSE:
      case m.GAMETIME_DB_KEY:
        setClock('gameClock', value, false);
        break;
      case m.ACTIONS.TIME.GAMECLOCK.START:
        setClock('gameClock', m.getNewTimerToStart(value, time), true);
        break;
      case m.ACTIONS.TIME.IS_PAUSE:
        setState('time', 'isCurrentlyPause', value);
        break;
      case m.ACTIONS.TIME.TIMEOUT.SET:
      case m.ACTIONS.TIME.TIMEOUT.PAUSE:
        setClock('timeoutClock', value, false);
        break;
      case m.ACTIONS.TIME.TIMEOUT.START:
        setClock('timeoutClock', value, true);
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

  /** Per team: applies new points, an increase while a period is shown with "+n" (see pointsAnimation.js). */
  const pointsAnimators = {
    home: createTeamPointsAnimator('home'),
    away: createTeamPointsAnimator('away'),
  };

  /**
   * @param {'home' | 'away'} team
   * @param {number} newValue
   */
  function setPointsAnimated(team, newValue) {
    pointsAnimators[team](newValue, state.time.period !== 0);
  }

  /**
   * The "+n" overlay is the markup's `#home` / `#away .points-container .animation` (looked up on every call, the
   * View's blocks follow the team).
   *
   * @param {'home' | 'away'} team
   */
  function createTeamPointsAnimator(team) {
    const getDiv = () => document.querySelector(`#${team} .points-container .animation`);
    const hide = (div) => {
      div.firstChild.innerHTML = '';
      div.classList.remove('setWithAnimate_Container');
      div.firstChild.classList.remove('setWithAnimate_Number');
    };
    return createPointsAnimator({
      getPoints: () => state[team].points,
      setPoints: (v) => setState(team, 'points', v),
      showAnimation: (diff) => {
        const div = getDiv();
        if (!div) {
          return;
        }
        // remove and re-add the classes (with a reflow in between), so a running animation starts over
        hide(div);
        void div.offsetWidth;
        div.firstChild.innerHTML = '+' + diff;
        div.classList.add('setWithAnimate_Container');
        div.firstChild.classList.add('setWithAnimate_Number');
      },
      hideAnimation: () => {
        const div = getDiv();
        if (div) {
          hide(div);
        }
      },
    });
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
   * Sets a clock (state.time[field]) and, if `running`, counts it down locally every 100 ms until 0.
   *
   * @param {'gameClock' | 'timeoutClock'} field
   * @param {number} timer tenths of a second
   * @param {boolean} running
   */
  function setClock(field, timer, running) {
    clearInterval(clockIntervals[field]);
    clockIntervals[field] = null;
    setState('time', field, timer);
    if (!running) {
      return;
    }
    clockIntervals[field] = setInterval(() => {
      if (state.time[field] <= 0) {
        setState('time', field, 0);
        clearInterval(clockIntervals[field]);
        clockIntervals[field] = null;
        return;
      }
      setState('time', field, state.time[field] - 1);
    }, 100);
  }

  return props.children({ state, setState, getPosessionArrowStyle, leftTeam, rightTeam });
}
