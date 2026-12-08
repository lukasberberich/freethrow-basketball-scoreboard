import { MetaProvider, Title } from '@solidjs/meta';
import manualHtml from '../../../../docs/Anleitung.md?html';
import '../main.css';
import './manual.css';

/** The user manual (docs/Anleitung.md), rendered to HTML at build time (see app/markdown.js). */
export function Manual() {
  return (
    <MetaProvider>
      <Title>Anleitung Scoreboard</Title>
      <div class="manual-page">
        <article class="manual" innerHTML={manualHtml} />
      </div>
    </MetaProvider>
  );
}
