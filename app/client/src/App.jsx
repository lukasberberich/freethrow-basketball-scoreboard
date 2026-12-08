import { MetaProvider, Title } from '@solidjs/meta';
import './main.css';

export function App() {
  return (
    <MetaProvider>
      <Title>Scoreboard</Title>
      <div class="main">
        <div class="rs-4 cs-12"></div>
        <a class="rs-6 cs-6" href="/controller">
          CONTROLLER
        </a>
        <a class="rs-6 cs-6" href="/view">
          VIEW
        </a>
        <a class="rs-6 cs-6" href="/stream">
          STREAM
        </a>
        <a class="rs-6 cs-6" href="/doc">
          ANLEITUNG
        </a>
      </div>
    </MetaProvider>
  );
}
