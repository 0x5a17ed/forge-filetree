import '../../ui/extension-page.css';
import '../../settings/preferences.css';
import './options.css';

import { render } from 'solid-js/web';

import { Options } from './Options';

const container = document.getElementById('app');
if (container) render(() => <Options />, container);
