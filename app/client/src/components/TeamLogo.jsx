import { createEffect, createSignal, on } from 'solid-js';
import * as m from '../main';
import { uploadVersions } from '../uploadVersions';

/**
 * Team logo plus its blurred shadow copy (`img.image-shadow`, styled by the surrounding `.points-logo`). Without a logo,
 * or if the file cannot be loaded (e.g. an old config.json names a logo that no longer exists), it shows the basketball
 * SVG (m.BASKETBALL_LOGO_URL). Renders two <img>, so the existing CSS of View, Stream and Controller keeps working.
 *
 * @param {{ logo: string | null, alt: string }} props logo: file name in logos/
 */
export function TeamLogo(props) {
  const [failed, setFailed] = createSignal(false);
  createEffect(
    on(
      () => props.logo,
      () => setFailed(false),
      { defer: true },
    ),
  );
  const src = () => (failed() ? m.BASKETBALL_LOGO_URL : m.getLogoSrc(props.logo, uploadVersions()));

  return (
    <>
      <img src={src()} alt={props.alt} onError={() => setFailed(true)} />
      <img class="image-shadow" src={src()} alt="" />
    </>
  );
}
