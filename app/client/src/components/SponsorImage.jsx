import { onMount } from 'solid-js';
import { fileSrc } from '../uploadVersions';

/**
 *
 * @param {{file: string; index: number; numOfFiles: number}} props
 * @returns
 */
export function SponsorImage(props) {
  let el;
  onMount(() => {
    var milliSecondsPerFrame = 5000;
    var keyframe = [];
    if (props.numOfFiles === 1) {
      keyframe = [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.9 }, { opacity: 0, offset: 1 }];
    } else {
      keyframe = [
        { opacity: 0 },
        { opacity: 1, offset: 1 / props.numOfFiles / 10 },
        { opacity: 1, offset: 1 / props.numOfFiles },
        { opacity: 0, offset: 1 / props.numOfFiles + 1 / props.numOfFiles / 10 },
        { opacity: 0, offset: 1 },
      ];
    }

    el.animate(keyframe, {
      delay: props.index * milliSecondsPerFrame,
      duration: props.numOfFiles * milliSecondsPerFrame,
      iterations: Infinity,
    });
  });
  return <div style={{ 'background-image': `url('${fileSrc('sponsors', props.file)}')` }} ref={el}></div>;
}
