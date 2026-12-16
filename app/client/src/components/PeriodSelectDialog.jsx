import { createEffect, createSignal, For, on, Show } from 'solid-js';
import * as g from '../gametime';

const [open, setOpen] = createSignal(false);
const [tiles, setTiles] = createSignal(null);
const [current, setCurrent] = createSignal({ period: 0, isCurrentlyPause: true });
const props = {
  setPeriod: () => {},
  setIsCurrentlyPause: () => {},
};

/**
 *
 * @param {Function} setPeriod
 * @param {Function} setIsCurrentlyPause
 * @param {{ period: number; isCurrentlyPause: boolean }} initialValue the current period
 * @param {import('../gametime').GameSettings} settings
 */
export function openPeriodSelectDialog(setPeriod, setIsCurrentlyPause, initialValue, settings) {
  props.setPeriod = setPeriod;
  props.setIsCurrentlyPause = setIsCurrentlyPause;
  setCurrent(initialValue);
  setTiles(g.getPeriodTiles(settings));
  setOpen(true);
}

function closePeriodDialog() {
  setOpen(false);
}

function isCurrent(option) {
  return option.period === current().period && option.isCurrentlyPause === current().isCurrentlyPause;
}

function select(option) {
  props.setPeriod(option.period);
  props.setIsCurrentlyPause(option.isCurrentlyPause);
  closePeriodDialog();
}

/** One period tile; the full label (e.g. 'Q 1 - PAUSE') is its accessible name. */
function Tile(tileProps) {
  return (
    <button
      type="button"
      class="btn tile"
      classList={{
        selected: isCurrent(tileProps.option),
        pause: tileProps.option.isCurrentlyPause && tileProps.option.period > 0,
      }}
      aria-label={tileProps.option.label}
      aria-pressed={isCurrent(tileProps.option)}
      onClick={() => select(tileProps.option)}
    >
      {tileProps.text ?? tileProps.option.label}
    </button>
  );
}

function Columns(columnsProps) {
  return (
    <div class="columns">
      <For each={columnsProps.columns}>
        {(column) => (
          <div class="column">
            <Tile option={column.play} />
            <Show when={column.pause} fallback={<span class="tile-placeholder" />}>
              <Tile option={column.pause} text="PAUSE" />
            </Show>
          </div>
        )}
      </For>
    </div>
  );
}

export function PeriodSelectDialog() {
  let dialog;
  createEffect(
    on(open, (v) => {
      if (v) {
        dialog.showModal();
        dialog.querySelector('button.tile.selected')?.focus();
      } else {
        dialog.close();
      }
    }),
  );

  return (
    <>
      <dialog class="period-dialog" ref={dialog} onClose={() => setOpen(false)}>
        <form method="dialog">
          <label class="center">PERIODE AUSWÄHLEN</label>
          <Show when={tiles()}>
            <div class="pregame">
              <Tile option={tiles().pregame} />
            </div>
            <Columns columns={tiles().periods} />
            <span class="hint">VERLÄNGERUNG</span>
            <Columns columns={tiles().overtimes} />
          </Show>
          <button type="button" class="btn btn-sub cancel" onClick={() => closePeriodDialog()}>
            Abbrechen
          </button>
        </form>
      </dialog>
      <style>{`dialog.period-dialog form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: min(520px, 90vw);
}

dialog.period-dialog .pregame {
  display: grid;
}

dialog.period-dialog .columns {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 8px;
}

dialog.period-dialog .column {
  display: grid;
  grid-template-rows: auto auto;
  align-content: start;
  gap: 4px;
}

dialog.period-dialog .btn.tile {
  font-weight: bold;
  white-space: nowrap;
}

dialog.period-dialog .btn.tile.pause {
  min-height: 32px;
  padding-block: 2px;
  font-size: 0.8rem;
  font-weight: normal;
}

dialog.period-dialog .btn.tile.selected {
  outline: 2px solid var(--highlight);
  outline-offset: -2px;
  background: color-mix(in srgb, var(--highlight) 30%, transparent);
  font-weight: bold;
}

dialog.period-dialog .hint {
  font-size: 0.85rem;
  letter-spacing: 0.08em;
}

dialog.period-dialog .cancel {
  align-self: flex-end;
}`}</style>
    </>
  );
}
