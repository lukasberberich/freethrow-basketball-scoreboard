/* @refresh reload */
import { render } from 'solid-js/web';

import './index.css';
import { Router, Route } from '@solidjs/router';
import { App } from './App';
import { Controller } from './controller/Controller';
import { View } from './view/View';
import { Stream } from './stream/Stream';
import { Manual } from './manual/Manual';

const root = document.getElementById('root');

if (import.meta.env.DEV && !(root instanceof HTMLElement)) {
  throw new Error(
    'Root element not found. Did you forget to add it to your index.html? Or maybe the id attribute got misspelled?',
  );
}

render(
  () => (
    <Router>
      <Route path="/" component={App} />
      <Route path="/controller" component={Controller} />
      <Route path="/view" component={View} />
      <Route path="/stream" component={Stream} />
      <Route path="/doc" component={Manual} />
    </Router>
  ),
  root,
);
