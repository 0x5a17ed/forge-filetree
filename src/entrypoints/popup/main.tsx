import '../../ui/extension-page.css';
import './popup.css';

import { render } from 'solid-js/web';

import { Popup } from './Popup';

const container = document.getElementById('app');
if (container) render(() => <Popup />, container);
