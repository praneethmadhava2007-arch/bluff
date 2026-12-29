import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { BLUFF_VERSION } from '@shared/version';

console.info(`BLUFF client ${BLUFF_VERSION}`);
(window as unknown as { BLUFF_VERSION: string }).BLUFF_VERSION = BLUFF_VERSION;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
