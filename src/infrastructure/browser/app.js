import { startApplication } from '../../ui/app/app.js';

const application = startApplication();
// Tests and the preview driver install this hook before loading the app.
window.onOrbitaReady?.(application);
