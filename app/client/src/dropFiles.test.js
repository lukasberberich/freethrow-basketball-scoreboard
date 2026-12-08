import { describe, expect, it, vi } from 'vitest';
import { DROP_TARGET_CLASS, dropFiles, hasFiles, isOverElement, preventFileDropNavigation } from './dropFiles.js';

function fakeElement(children = []) {
  const classes = new Set();
  return {
    classes,
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
    contains: (other) => other === undefined || children.includes(other),
    getBoundingClientRect: () => ({ left: 100, right: 300, top: 50, bottom: 150 }),
  };
}

function fakeEvent(types, extra = {}) {
  return {
    dataTransfer: { types, files: ['FILELIST'], dropEffect: 'none' },
    currentTarget: fakeElement(),
    // inside fakeElement's box
    clientX: 200,
    clientY: 100,
    defaultPrevented: false,
    preventDefault: vi.fn(function () {
      this.defaultPrevented = true;
    }),
    ...extra,
  };
}

function fakeInput() {
  return { files: null, dispatchEvent: vi.fn() };
}

describe('hasFiles', () => {
  it('is true only for files from the computer', () => {
    expect(hasFiles({ types: ['Files'] })).toBe(true);
    expect(hasFiles({ types: ['text/uri-list', 'text/html'] })).toBe(false);
    expect(hasFiles(null)).toBe(false);
  });
});

describe('isOverElement', () => {
  it('is true inside the box, edges included', () => {
    const currentTarget = fakeElement();
    expect(isOverElement({ currentTarget, clientX: 100, clientY: 50 })).toBe(true);
    expect(isOverElement({ currentTarget, clientX: 300, clientY: 150 })).toBe(true);
  });

  it('is false outside the box', () => {
    const currentTarget = fakeElement();
    expect(isOverElement({ currentTarget, clientX: 99, clientY: 100 })).toBe(false);
    expect(isOverElement({ currentTarget, clientX: 200, clientY: 151 })).toBe(false);
  });
});

describe('dropFiles', () => {
  it('accepts dragged files and highlights the zone', () => {
    const e = fakeEvent(['Files']);
    dropFiles(fakeInput).onDragOver(e);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(e.dataTransfer.dropEffect).toBe('copy');
    expect(e.currentTarget.classes.has(DROP_TARGET_CLASS)).toBe(true);
  });

  it('puts dropped files into the input and triggers its change handler', () => {
    const input = fakeInput();
    const e = fakeEvent(['Files']);
    e.currentTarget.classList.add(DROP_TARGET_CLASS);
    dropFiles(() => input).onDrop(e);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(input.files).toEqual(['FILELIST']);
    expect(input.dispatchEvent).toHaveBeenCalledOnce();
    expect(input.dispatchEvent.mock.calls[0][0].type).toBe('change');
    expect(e.currentTarget.classes.size).toBe(0);
  });

  it('ignores drags without files and drops while disabled', () => {
    const input = fakeInput();
    const text = fakeEvent(['text/plain']);
    dropFiles(() => input).onDragOver(text);
    dropFiles(() => input).onDrop(text);
    const disabled = fakeEvent(['Files']);
    dropFiles(
      () => input,
      () => true,
    ).onDrop(disabled);
    expect(text.preventDefault).not.toHaveBeenCalled();
    expect(disabled.preventDefault).not.toHaveBeenCalled();
    expect(input.dispatchEvent).not.toHaveBeenCalled();
  });

  it('ignores the backdrop of a dialog (outside its box) and removes the highlight there', () => {
    const input = fakeInput();
    const { onDragOver, onDrop } = dropFiles(() => input);
    const over = fakeEvent(['Files']);
    onDragOver(over);
    expect(over.currentTarget.classes.has(DROP_TARGET_CLASS)).toBe(true);
    const backdrop = fakeEvent(['Files'], { currentTarget: over.currentTarget, clientX: 50 });
    onDragOver(backdrop);
    onDrop(backdrop);
    expect(backdrop.preventDefault).not.toHaveBeenCalled();
    expect(over.currentTarget.classes.has(DROP_TARGET_CLASS)).toBe(false);
    expect(input.dispatchEvent).not.toHaveBeenCalled();
  });

  it('keeps the highlight when moving onto a child, removes it when leaving', () => {
    const child = {};
    const zone = fakeElement([child]);
    zone.classList.add(DROP_TARGET_CLASS);
    const { onDragLeave } = dropFiles(fakeInput);
    onDragLeave({ currentTarget: zone, relatedTarget: child });
    expect(zone.classes.has(DROP_TARGET_CLASS)).toBe(true);
    onDragLeave({ currentTarget: zone, relatedTarget: null });
    expect(zone.classes.has(DROP_TARGET_CLASS)).toBe(false);
  });
});

describe('preventFileDropNavigation', () => {
  function listen() {
    const handlers = {};
    preventFileDropNavigation({ addEventListener: (type, fn) => (handlers[type] = fn) });
    return handlers;
  }

  it('stops the browser from opening files dropped outside a drop zone', () => {
    const handlers = listen();
    const e = fakeEvent(['Files']);
    handlers.drop(e);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(e.dataTransfer.dropEffect).toBe('none');
  });

  it('leaves drops handled by a drop zone and drags without files alone', () => {
    const handlers = listen();
    const handled = fakeEvent(['Files'], { defaultPrevented: true });
    handled.dataTransfer.dropEffect = 'copy';
    handlers.dragover(handled);
    expect(handled.dataTransfer.dropEffect).toBe('copy');
    const text = fakeEvent(['text/plain']);
    handlers.dragover(text);
    expect(text.preventDefault).not.toHaveBeenCalled();
  });
});
